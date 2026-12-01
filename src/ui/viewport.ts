export function bindVisualViewport(): void {
  const viewport = window.visualViewport
  let queued = false
  let last = -1
  const apply = () => {
    const height = Math.round(viewport?.height ?? window.innerHeight)
    if (height === last) return
    last = height
    document.documentElement.style.setProperty('--app-h', `${height}px`)
  }
  const schedule = () => {
    if (queued) return
    queued = true
    if (typeof requestAnimationFrame !== 'function') {
      queued = false
      apply()
      return
    }
    requestAnimationFrame(() => {
      queued = false
      apply()
    })
  }
  apply()
  viewport?.addEventListener('resize', schedule, { passive: true })
  viewport?.addEventListener('scroll', schedule, { passive: true })
  window.addEventListener('resize', schedule, { passive: true })
  window.addEventListener('orientationchange', schedule, { passive: true })
}
