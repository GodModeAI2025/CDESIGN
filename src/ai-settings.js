import { localize } from './i18n.js'
import { $, esc, modal, field, submitRow, toast } from './ui.js'
import { defaultModels, requestGemini } from './gemini.js'

const slot = 'cdesign.gemini.v1'
const encoder = new TextEncoder()
let active
function stored() {
  try {
    return localStorage.getItem(slot)
  } catch {
    return null
  }
}
function lock() {
  active = undefined
}
window.addEventListener('pagehide', lock)
window.addEventListener('storage', (event) => {
  if (event.key === slot || event.key === null) lock()
})
export const hasGemini = () => !!active

async function derive(password, salt) {
  const material = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, [
    'deriveKey',
  ])
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 600000 },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}

async function protect(config, password) {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const key = await derive(password, salt)
  const bytes = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    encoder.encode(JSON.stringify(config)),
  )
  return JSON.stringify({ salt: [...salt], iv: [...iv], data: [...new Uint8Array(bytes)] })
}

async function unlock(raw, password) {
  try {
    const { salt, iv, data } = JSON.parse(raw)
    const key = await derive(password, Uint8Array.from(salt))
    const bytes = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: Uint8Array.from(iv) },
      key,
      Uint8Array.from(data),
    )
    return JSON.parse(new TextDecoder().decode(bytes))
  } catch {
    throw Error(
      'Entsperren fehlgeschlagen. Prüfe dein Passwort oder entferne den Eintrag und gib den API-Schlüssel neu ein.',
    )
  }
}

export async function directGemini(consent, mode, input) {
  if (!active)
    throw Error('Öffne im KI-Studio „KI einrichten“ und gib deinen Schlüssel ein oder entsperre ihn.')
  if (!consent) throw Error('Bestätige bitte die Übertragung an Google.')
  const form = $('#modal form')
  const dialog = $('#modal')
  const controller = new AbortController()
  const abort = () => controller.abort()
  dialog.addEventListener('close', abort)
  try {
    const result = await requestGemini({ ...active, mode, input, signal: controller.signal })
    if (!form.isConnected || !dialog.open) throw Error('Abgebrochen.')
    return result
  } finally {
    dialog.removeEventListener('close', abort)
  }
}

const secret = (label, name, attrs = '') =>
  field(
    label,
    '<input type="password" name="' +
      name +
      '" required maxlength="256" autocomplete="off" spellcheck="false" autocapitalize="off" ' +
      attrs +
      '>',
  )
const modelFields = Object.entries({ text: 'Text und Grafik', image: 'Bild', video: 'Video' })
  .map(([k, label]) =>
    field(
      label,
      '<input name="' +
        k +
        '" maxlength="90" pattern="[a-zA-Z0-9._\\-]+" placeholder="' +
        defaultModels[k] +
        '">',
    ),
  )
  .join('')
const removeButton =
  '<button type="button" class="outline danger" id="forget-key">Schlüssel entfernen</button>'
const address =
  '<a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer">Google AI Studio öffnen ↗</a>'
const note =
  '<p>CDESIGN liefert kein KI-Modell und keinen API-Schlüssel mit. Erst nach deiner Bestätigung geht der Auftrag an Google. Kosten fallen gegebenenfalls in deinem Google-Projekt an. <a href="#ki-hinweise">KI-Hinweise und Nutzungsbedingungen</a> · <a href="#datenschutz">Datenschutz</a></p>'

export function aiSettings() {
  const saved = stored()
  const title = 'KI einrichten'
  const canStore = !!window.crypto?.subtle
  if (active) {
    modal(
      title,
      '<h3>Gemini · Schlüssel entsperrt</h3><p>' +
        (saved ? 'In diesem Browser verschlüsselt gespeichert.' : 'Nur für diesen Tab bis zum Neuladen.') +
        ' Der Zugang wurde beim Einrichten nicht online geprüft.</p>' +
        '<p>Text und Grafik · ' +
        esc(active.models.text) +
        '<br>Bild · ' +
        esc(active.models.image) +
        '<br>Video · ' +
        esc(active.models.video) +
        '</p>' +
        note +
        address +
        (saved ? '<button id="lock-key" type="button" class="soft">Jetzt sperren</button>' : '') +
        removeButton +
        '<button type="submit" class="primary">Fertig</button>',
    )
    if (saved)
      $('#lock-key').onclick = () => {
        lock()
        $('#modal').close()
        toast('Schlüssel gesperrt.')
      }
  } else {
    const entry =
      '<p>Für Gemini brauchst du einen eigenen, dafür freigegebenen API-Schlüssel. Prüfe vorab die <a href="#ki-hinweise">Voraussetzungen für deinen Zugang</a>. Kopiere den Schlüssel aus Google AI Studio hierher.</p>' +
      address +
      secret('Gemini-API-Schlüssel', 'apiKey', 'minlength="16" placeholder="Schlüssel einfügen"') +
      '<details><summary>Modelle anpassen (optional)</summary><div class="stack">' +
      modelFields +
      '</div></details>' +
      (canStore
        ? '<label class="check"><input type="checkbox" name="remember">Auf diesem Gerät verschlüsselt speichern</label>' +
          '<div id="protect-key" class="stack" hidden><p>Wähle ein eigenes Passwort für CDESIGN. Du brauchst es nach dem Neuladen zum Entsperren.</p>' +
          secret('Neues Passwort (mindestens 12 Zeichen)', 'password', 'disabled minlength="12"') +
          secret('Passwort wiederholen', 'repeat', 'disabled minlength="12"') +
          '</div>'
        : '') +
      '<p id="one-tab">Ohne Häkchen gilt der Schlüssel bis zum Neuladen oder Schließen dieses Tabs.</p>'
    const resume =
      '<p>Dein Gemini-Schlüssel ist in diesem Browser verschlüsselt gespeichert. Gib dein CDESIGN-Passwort ein.</p>' +
      secret('Passwort zum Entsperren', 'password') +
      removeButton
    modal(
      title,
      (saved ? resume : entry) + note + submitRow(saved ? 'Entsperren' : 'Schlüssel verwenden'),
      async (data) => {
        let config, sealed
        if (saved) {
          config = await unlock(saved, data.password)
        } else {
          const key = data.apiKey.trim()
          if (!/^[\x21-\x7e]{16,256}$/.test(key))
            throw Error('Füge bitte den vollständigen API-Schlüssel ohne Leerzeichen ein.')
          const models = {}
          for (const k of Object.keys(defaultModels)) models[k] = data[k].trim() || defaultModels[k]
          config = { key, models }
          if (data.remember) {
            if (data.password.trim().length < 12 || data.password !== data.repeat)
              throw Error('Wähle ein Passwort mit mindestens 12 Zeichen und gib es zweimal gleich ein.')
            sealed = await protect(config, data.password)
          }
        }
        if (!form.isConnected || !$('#modal').open) return false
        if (saved !== stored())
          throw Error('Die Einstellungen wurden in einem anderen Tab geändert. Öffne „KI einrichten“ erneut.')
        if (sealed) {
          try {
            localStorage.setItem(slot, sealed)
          } catch {
            throw Error(
              'Der Browser blockiert das Speichern. Entferne das Häkchen für die Nutzung in diesem Tab.',
            )
          }
        }
        active = config
        form.reset()
        toast(
          sealed
            ? 'Gemini-Schlüssel verschlüsselt gespeichert.'
            : 'Gemini-Schlüssel für diesen Tab entsperrt.',
        )
      },
      'ai-settings',
    )
    const form = $('#modal form')
    form.autocomplete = 'off'
    $('#modal').addEventListener('close', () => form.reset(), { once: true })
    if (!saved && canStore)
      form.elements.remember.onchange = () => {
        const remember = form.elements.remember.checked
        $('#protect-key').hidden = !remember
        $('#one-tab').hidden = remember
        for (const input of $('#protect-key').querySelectorAll('input')) input.disabled = !remember
        form.querySelector('button[type=submit]').textContent = remember ? 'Speichern' : 'Schlüssel verwenden'
      }
  }
  const remove = $('#forget-key')
  if (remove)
    remove.onclick = () => {
      if (
        !window.confirm(
          localize('Gemini-Schlüssel aus CDESIGN in diesem Browser entfernen? Der Schlüssel bei Google bleibt gültig.'),
        )
      )
        return
      lock()
      if (saved) {
        try {
          localStorage.removeItem(slot)
        } catch {
          toast('Schlüssel gesperrt. Löschen im Browser fehlgeschlagen.')
          $('#modal').close()
          return
        }
      }
      $('#modal').close()
      toast('Gemini-Schlüssel aus diesem Browser entfernt.')
    }
}
