export const prefs = {
  best: 0,
  music: 0.45,
  effects: 0.75,
  mute: false,
  attackBar: true,
  reduced: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
}
try {
  Object.assign(prefs, JSON.parse(localStorage.getItem('inkblade.settings') ?? '{}'))
} catch {
  /* storage disabled */
}
export function save() {
  try {
    localStorage.setItem('inkblade.settings', JSON.stringify(prefs))
  } catch {
    /* session only */
  }
}
