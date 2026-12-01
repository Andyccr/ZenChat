import { MAX_NICK_LENGTH } from '../config/app'
import type { Identity } from './types'

const NICK_KEY = 'zenchat.nick'
const ID_KEY = 'zenchat.peerId'

const FALLBACK_NICKS = [
  '闲云',
  '青石',
  '疏影',
  '晚风',
  '折柳',
  '听雨',
  '归舟',
  '松风',
]

const HEX = '0123456789abcdef'

export function randomHex(bytes: number): string {
  const buf = new Uint8Array(bytes)
  crypto.getRandomValues(buf)
  let out = ''
  for (let i = 0; i < buf.length; i += 1) {
    const value = buf[i] ?? 0
    out += HEX.charAt(value >> 4) + HEX.charAt(value & 15)
  }
  return out
}

const EARTH_COLORS = ['#c15f3c', '#8b5e3c', '#5c6b4a', '#6b4f3a', '#9a6b3f', '#4a6b62', '#7a4e3a', '#5a5568']
const colorCache = new Map<string, string>()

export function colorFromId(id: string): string {
  const cached = colorCache.get(id)
  if (cached) return cached
  let hash = 2166136261
  for (let i = 0; i < id.length; i += 1) {
    hash ^= id.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  const color = EARTH_COLORS[Math.abs(hash) % EARTH_COLORS.length] ?? '#c15f3c'
  if (colorCache.size > 512) colorCache.clear()
  colorCache.set(id, color)
  return color
}

export function sanitizeNick(raw: string): string {
  const collapsed = raw.replace(/\s+/g, ' ').trim()
  let out = ''
  let count = 0
  for (const ch of collapsed) {
    const code = ch.codePointAt(0) ?? 0
    if (code < 32 || code === 127) continue
    out += ch
    count += 1
    if (count >= MAX_NICK_LENGTH) break
  }
  return out
}

export function defaultNick(id: string): string {
  const index = Number.parseInt(id.slice(0, 4), 16) % FALLBACK_NICKS.length
  return FALLBACK_NICKS[index] ?? '闲云'
}

export function loadIdentity(): Identity {
  const existingId = sessionStorage.getItem(ID_KEY)
  const id = existingId && /^[0-9a-f]{16,}$/i.test(existingId) ? existingId : randomHex(12)
  sessionStorage.setItem(ID_KEY, id)

  const storedNick = localStorage.getItem(NICK_KEY)
  const nick = sanitizeNick(storedNick ?? '') || defaultNick(id)
  localStorage.setItem(NICK_KEY, nick)
  return { id, nick }
}

export function persistNick(nick: string): string {
  const clean = sanitizeNick(nick) || defaultNick(loadIdentity().id)
  localStorage.setItem(NICK_KEY, clean)
  return clean
}
