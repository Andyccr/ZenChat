import { TYPING_TTL_MS } from '../config/app'
import type { Runtime } from './runtime'
import type { Member } from './types'

export class Presence {
  private members = new Map<string, Member>()
  private typingTimers = new Map<string, number>()

  constructor(
    private runtime: Pick<Runtime, 'now' | 'setTimeout' | 'clearTimeout'>,
    private onTypingEnd: (peerId: string) => void = () => undefined,
    private typingTtl = TYPING_TTL_MS,
  ) {}

  upsert(id: string, nick: string, features?: string[]): Member {
    const now = this.runtime.now()
    const existing = this.members.get(id)
    if (existing) {
      existing.nick = nick
      existing.lastSeenAt = now
      if (features) existing.features = features
      return existing
    }
    const member: Member = {
      id,
      nick,
      joinedAt: now,
      lastSeenAt: now,
      rttMs: null,
      typing: false,
      features: features ?? [],
    }
    this.members.set(id, member)
    return member
  }

  supports(feature: string): boolean {
    return this.idsWith(feature).length > 0
  }

  idsWith(feature: string): string[] {
    const ids: string[] = []
    for (const member of this.members.values()) {
      if (member.features.includes(feature)) ids.push(member.id)
    }
    return ids
  }

  size(): number {
    return this.members.size
  }

  remove(id: string): Member | undefined {
    this.clearTypingTimer(id)
    const member = this.members.get(id)
    this.members.delete(id)
    return member
  }

  markTyping(peerId: string): boolean {
    const member = this.members.get(peerId)
    if (!member) return false
    member.typing = true
    this.clearTypingTimer(peerId)
    this.typingTimers.set(
      peerId,
      this.runtime.setTimeout(() => {
        const current = this.members.get(peerId)
        if (current) {
          current.typing = false
          this.onTypingEnd(peerId)
        }
      }, this.typingTtl),
    )
    return true
  }

  setRtt(peerId: string, rttMs: number): boolean {
    const member = this.members.get(peerId)
    if (!member) return false
    member.rttMs = rttMs
    return true
  }

  list(): Member[] {
    return [...this.members.values()]
  }

  prune(maxAgeMs: number, keep: Iterable<string> = []): Member[] {
    const held = keep instanceof Set ? keep : new Set(keep)
    const cutoff = this.runtime.now() - maxAgeMs
    const gone: Member[] = []
    for (const member of this.members.values()) {
      if (member.lastSeenAt < cutoff && !held.has(member.id)) gone.push(member)
    }
    for (const member of gone) this.remove(member.id)
    return gone
  }

  clear(): void {
    for (const id of this.typingTimers.keys()) this.clearTypingTimer(id)
    this.members.clear()
  }

  private clearTypingTimer(peerId: string): void {
    const previous = this.typingTimers.get(peerId)
    if (previous !== undefined) this.runtime.clearTimeout(previous)
    this.typingTimers.delete(peerId)
  }
}
