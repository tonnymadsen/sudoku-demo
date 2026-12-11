import { LEVELS, type Level } from '../engine'
import { readJson, writeJson, type KeyValueStore } from './storage'

const KEY = 'sudoku:v1:settings'

export type Theme = 'auto' | 'light' | 'dark'
export const THEMES: readonly Theme[] = ['auto', 'light', 'dark']

export interface Settings {
  theme: Theme
  haptics: boolean
  /** Difficulty used for the first puzzle and preselected in the New game dialog. */
  level: Level
}

export const DEFAULT_SETTINGS: Settings = { theme: 'auto', haptics: true, level: 'easy' }

export function loadSettings(store: KeyValueStore | null): Settings {
  const s = readJson<Partial<Settings>>(store, KEY)
  return {
    theme: THEMES.includes(s?.theme as Theme) ? (s!.theme as Theme) : DEFAULT_SETTINGS.theme,
    haptics: typeof s?.haptics === 'boolean' ? s.haptics : DEFAULT_SETTINGS.haptics,
    level: (LEVELS as readonly string[]).includes(s?.level as string) ? (s!.level as Level) : DEFAULT_SETTINGS.level,
  }
}

export function saveSettings(store: KeyValueStore | null, settings: Settings): void {
  writeJson(store, KEY, settings)
}

/** `auto` follows the system; light/dark force a scheme (see styles.css). */
export function applyTheme(theme: Theme, root: HTMLElement = document.documentElement): void {
  if (theme === 'auto') delete root.dataset.theme
  else root.dataset.theme = theme
  // Match the browser/PWA title bar to the page background.
  const bg = getComputedStyle(root).getPropertyValue('--bg').trim()
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]:not([media])')
  if (meta && bg) meta.content = bg
}
