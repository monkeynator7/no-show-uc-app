export type Mode = 'light' | 'dark'

export function currentMode(): Mode {
  const set = document.documentElement.dataset.mode
  if (set === 'light' || set === 'dark') return set
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

export function setMode(mode: Mode): void {
  document.documentElement.dataset.mode = mode
  try {
    localStorage.setItem('mode', mode)
  } catch {
    // Private mode: the choice lasts for this page only.
  }
}
