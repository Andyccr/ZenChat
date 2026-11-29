import type { ResolvedTheme, ThemePreference } from '../core/types'

// The pre-paint script in src/index.html reads this same key.
const KEY = 'zenchat.theme'
const THEME_COLOR = { light: '#faf9f5', dark: '#161412' } as const

export function loadThemePreference(): ThemePreference {
  const stored = localStorage.getItem(KEY)
  if (stored === 'light' || stored === 'dark' || stored === 'system') return stored
  return 'system'
}

export function persistThemePreference(pref: ThemePreference): void {
  localStorage.setItem(KEY, pref)
}

export function cycleTheme(pref: ThemePreference): ThemePreference {
  if (pref === 'system') return 'light'
  if (pref === 'light') return 'dark'
  return 'system'
}

export function systemPrefersDark(): boolean {
  return window.matchMedia('(prefers-color-scheme: dark)').matches
}

export function resolveTheme(pref: ThemePreference, systemDark = systemPrefersDark()): ResolvedTheme {
  if (pref === 'system') return systemDark ? 'dark' : 'light'
  return pref
}

export function applyTheme(pref: ThemePreference): ResolvedTheme {
  const resolved = resolveTheme(pref)
  const root = document.documentElement
  root.dataset.theme = resolved
  root.dataset.themePref = pref
  root.style.colorScheme = resolved
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLOR[resolved])
  return resolved
}

export function themeLabel(pref: ThemePreference): string {
  if (pref === 'light') return '白天'
  if (pref === 'dark') return '黑夜'
  return '跟随系统'
}
