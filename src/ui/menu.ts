import { LEVELS, LEVEL_LABEL } from '../engine'
import { THEMES, type Settings, type Theme } from '../game/settings'
import { averageMs, type Stats } from '../game/stats'
import { formatTime } from './format'
import { showDialog } from './dialog'

const THEME_LABEL: Record<Theme, string> = { auto: 'Auto', light: 'Light', dark: 'Dark' }

export type MenuResult = 'autonotes' | 'check' | 'reveal' | 'close'

export interface MenuDeps {
  getSettings(): Settings
  setSettings(next: Settings): void
  getStats(): Stats
}

function statsTable(stats: Stats): HTMLTableElement {
  const table = document.createElement('table')
  table.className = 'stats'
  const head = table.createTHead().insertRow()
  for (const h of ['Level', 'Played', 'Won', 'Best', 'Average']) {
    const th = document.createElement('th')
    th.textContent = h
    head.append(th)
  }
  const body = table.createTBody()
  for (const level of LEVELS) {
    const s = stats[level]
    const avg = averageMs(s)
    const cells = [
      LEVEL_LABEL[level],
      String(s.started),
      String(s.won),
      s.bestMs === null ? '-' : formatTime(s.bestMs),
      avg === null ? '-' : formatTime(avg),
    ]
    const row = body.insertRow()
    cells.forEach((c, i) => {
      const td = row.insertCell()
      td.textContent = c
      if (i === 0) td.className = 'level-name'
    })
  }
  return table
}

/** The menu. Theme, haptics and statistics keep it open; Check and Reveal return to the caller. */
export async function showMenu(deps: MenuDeps): Promise<MenuResult> {
  for (;;) {
    const settings = deps.getSettings()
    const choice = await showDialog(
      'Menu',
      '',
      [
        { label: 'Fill all notes', value: 'autonotes' },
        { label: 'Check for mistakes', value: 'check' },
        { label: 'Reveal solution', value: 'reveal' },
        { label: 'Statistics', value: 'stats' },
        { label: `Theme: ${THEME_LABEL[settings.theme]}`, value: 'theme' },
        { label: `Vibration: ${settings.haptics ? 'On' : 'Off'}`, value: 'haptics' },
        { label: 'Close', value: 'close', primary: true },
      ],
      { column: true },
    )
    if (choice === 'autonotes' || choice === 'check' || choice === 'reveal') return choice
    if (choice === 'stats') {
      await showDialog('Statistics', '', [{ label: 'Close', value: 'close', primary: true }], {
        body: statsTable(deps.getStats()),
      })
    } else if (choice === 'theme') {
      const next = THEMES[(THEMES.indexOf(settings.theme) + 1) % THEMES.length]!
      deps.setSettings({ ...settings, theme: next })
    } else if (choice === 'haptics') {
      deps.setSettings({ ...settings, haptics: !settings.haptics })
    } else {
      return 'close'
    }
  }
}
