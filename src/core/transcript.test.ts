import { describe, expect, it } from 'vitest'
import { MAX_LOG_LINES, MAX_SEEN_IDS } from '../config/app'
import { chatLine, systemLine, Transcript } from './transcript'

function chat(id: string, text = id): ReturnType<typeof chatLine> {
  return chatLine({ id, fromId: 'a', nick: '晚风', text, ts: 1, self: false })
}

describe('Transcript', () => {
  it('hydrates, dedupes chat ids, and keeps system lines', () => {
    const log = new Transcript()
    log.hydrate([systemLine('s1', 'in', 1), chat('c1', 'hi')])
    expect(log.append(chat('c1', 'hi'))).toBeNull()
    expect(log.append(chat('c2', 'there'))?.id).toBe('c2')
    expect(log.append(systemLine('s2', 'out', 2))?.kind).toBe('system')
    expect(log.snapshot().map((line) => line.id)).toEqual(['s1', 'c1', 'c2', 's2'])
  })

  it('trims the live log and caps remembered ids', () => {
    const log = new Transcript()
    for (let i = 0; i < MAX_LOG_LINES + 5; i += 1) log.append(chat(`id-${i}`))
    expect(log.snapshot()).toHaveLength(MAX_LOG_LINES)
    expect(log.snapshot()[0]?.id).toBe('id-5')
    expect(log.has('id-0')).toBe(true)
    expect(log.get('id-0')).toBeUndefined()
    expect(log.get('id-5')?.id).toBe('id-5')
    expect(log.get(`id-${MAX_LOG_LINES + 4}`)?.id).toBe(`id-${MAX_LOG_LINES + 4}`)

    const ids = new Transcript()
    for (let i = 0; i < MAX_SEEN_IDS + 10; i += 1) ids.remember(`seen-${i}`)
    expect(ids.has('seen-0')).toBe(false)
    expect(ids.has(`seen-${MAX_SEEN_IDS + 9}`)).toBe(true)
  })

  it('drops pending delivery when hydrating a cached log but keeps failed lines', () => {
    const log = new Transcript()
    log.hydrate([
      chatLine({ id: 'aabbccdd', fromId: 'me', nick: '晚风', text: 'hi', ts: 1, self: true, delivery: 'pending' }),
      chatLine({ id: 'eeff0011', fromId: 'me', nick: '晚风', text: 'retry', ts: 2, self: true, delivery: 'failed' }),
    ])
    const [pending, failed] = log.snapshot()
    expect(pending && pending.kind === 'chat' ? pending.delivery : 'missing').toBeUndefined()
    expect(failed).toMatchObject({ kind: 'chat', id: 'eeff0011', delivery: 'failed' })
    expect(log.get('eeff0011')).toMatchObject({ text: 'retry' })
  })

  it('merges sync history by id and exports durable chats newest-last', () => {
    const log = new Transcript()
    log.append(chat('c2', '后'))
    expect(
      log.mergeSync(
        [
          { id: 'c1', fromId: 'a', nick: '晚风', text: '先', ts: 0 },
          { id: 'c2', fromId: 'a', nick: '晚风', text: '后', ts: 1 },
        ],
        'local',
      ),
    ).toBe(true)
    expect(log.snapshot().map((line) => line.id)).toEqual(['c1', 'c2'])
    expect(log.exportSync().map((line) => line.id)).toEqual(['c1', 'c2'])
    expect(log.mergeSync([{ id: 'c1', fromId: 'a', nick: '晚风', text: '先', ts: 0 }], 'local')).toBe(false)
  })
})
