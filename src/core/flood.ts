type HitWindow = {
  at: number[]
  head: number
}

export class FloodGate {
  private hits = new Map<string, HitWindow>()

  allow(key: string, now: number, limit: number, windowMs: number): boolean {
    const cutoff = now - windowMs
    const window = this.hits.get(key)
    if (!window) {
      if (limit <= 0) return false
      this.hits.set(key, { at: [now], head: 0 })
      return true
    }
    while (window.head < window.at.length && (window.at[window.head] ?? 0) <= cutoff) window.head += 1
    const live = window.at.length - window.head
    if (live >= limit) {
      this.compact(window)
      return false
    }
    this.compact(window)
    window.at.push(now)
    return true
  }

  drop(peerId: string): void {
    const prefix = `${peerId}:`
    const stale: string[] = []
    for (const key of this.hits.keys()) {
      if (key.startsWith(prefix)) stale.push(key)
    }
    for (const key of stale) this.hits.delete(key)
  }

  clear(): void {
    this.hits.clear()
  }

  private compact(window: HitWindow): void {
    if (window.head === 0) return
    if (window.head > 16 || window.head * 2 >= window.at.length) {
      window.at = window.at.slice(window.head)
      window.head = 0
    }
  }
}
