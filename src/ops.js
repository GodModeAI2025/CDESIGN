import { updateText } from './text-edit.js'
import { parseProject, serialize } from './model.js'
const editable = new Set([
  'text',
  'fill',
  'x',
  'y',
  'width',
  'height',
  'rotation',
  'opacity',
  'fontSize',
  'bold',
  'italic',
  'visible',
  'name',
])
export function applyOperations(doc, ops) {
  if (!Array.isArray(ops) || !ops.length || ops.length > 1000)
    throw Error('1 bis 1.000 Änderungen erforderlich.')
  const next = structuredClone(doc)
  for (const op of ops) {
    const item = Number.isInteger(op.page) && next.pages[op.page]?.elements.find((e) => e.id === op.id)
    if (!item || item.locked) throw Error('Ebene fehlt oder ist gesperrt.')
    if (!op.set || !Object.keys(op.set).length) throw Error('Änderung fehlt.')
    for (const [k, v] of Object.entries(op.set)) {
      if (!editable.has(k) || (!Object.hasOwn(item, k) && k !== 'name'))
        throw Error('Unzulässige Eigenschaft ' + k)
      if (k === 'text' && item.runs && typeof v === 'string') updateText(item, v)
      item[k] = v
    }
  }
  return parseProject(serialize(next))
}
export function readPlugin(raw) {
  if (
    raw?.format !== 'CDESIGN-plugin' ||
    raw.version !== 1 ||
    typeof raw.name !== 'string' ||
    !raw.name.trim() ||
    raw.name.length > 80 ||
    !Array.isArray(raw.steps) ||
    !raw.steps.length ||
    raw.steps.length > 40
  )
    throw Error('Kein gültiges CDESIGN-Plugin.')
  for (const s of raw.steps) {
    if (!['set', 'add', 'multiply', 'replace'].includes(s.op) || !editable.has(s.key))
      throw Error('Unbekannte Plugin-Operation.')
    if (!['number', 'string', 'boolean'].includes(typeof s.value) || String(s.value).length > 500)
      throw Error('Ungültiger Wert.')
    if (s.op === 'replace' && (typeof s.find !== 'string' || !s.find.length)) throw Error('Suchtext fehlt.')
  }
  return raw
}
export function runPlugin(doc, plugin, ids, index) {
  const ops = [],
    { steps } = readPlugin(plugin)
  for (const [page, p] of doc.pages.entries())
    for (const e of p.elements) {
      if (e.locked || (ids.length && (page !== index || !ids.includes(e.id)))) continue
      const set = {}
      for (const step of steps) {
        const k = step.key,
          v = step.value,
          was = set[k] ?? e[k]
        if ((step.type && step.type !== e.type) || !Object.hasOwn(e, k)) continue
        if (step.op === 'set') set[k] = v
        else if (step.op === 'add') set[k] = Number(was) + Number(v)
        else if (step.op === 'multiply') set[k] = Number(was) * Number(v)
        else if (typeof was === 'string') {
          const parts = was.split(step.find)
          if (parts.length * String(v).length > 50000) throw Error('Ergebnis zu groß.')
          set[k] = parts.join(String(v))
        }
      }
      if (Object.keys(set).length) ops.push({ page, id: e.id, set })
    }
  return applyOperations(doc, ops)
}
