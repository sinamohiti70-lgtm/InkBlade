import { prefs, save } from './persistence'
import { sound } from './sound'
const el = (id: string) => document.getElementById(id)!
const field = (id: string) => el(id) as HTMLInputElement
let dialog: HTMLElement | undefined
function reflect() {
  field('music').value = String(prefs.music)
  field('effects').value = String(prefs.effects)
  field('motion').checked = prefs.reduced
  field('muted').checked = prefs.mute
  field('showAttackBar').checked = prefs.attackBar
  el('mute').classList.toggle('muted', prefs.mute)
  el('mute').setAttribute('aria-label', prefs.mute ? 'Unmute' : 'Mute')
  sound.mix(sound.pressure)
}
export function close() {
  if (!dialog) return false
  dialog.hidden = true
  dialog = undefined
  for (const id of ['menu', 'tools', 'pauseMenu']) el(id).style.visibility = ''
  return true
}
export function options() {
  reflect()
  field('showAttackBar').onchange = () => {
    prefs.attackBar = field('showAttackBar').checked
    save()
  }
  el('mute').onclick = () => {
    prefs.mute = !prefs.mute
    reflect()
    save()
  }
  for (const id of ['help', 'options', 'adjust'])
    el(id).onclick = () => {
      dialog = el(id === 'help' ? 'how' : 'settings')
      for (const key of ['menu', 'tools', 'pauseMenu']) el(key).style.visibility = 'hidden'
      dialog.hidden = false
    }
  el('settings').oninput = () => {
    prefs.effects = field('effects').valueAsNumber
    prefs.music = field('music').valueAsNumber
    prefs.mute = field('muted').checked
    prefs.reduced = field('motion').checked
    reflect()
    save()
  }
  for (const btn of document.querySelectorAll<HTMLButtonElement>('.close')) btn.onclick = close
}
