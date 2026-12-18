// A snapshot is compared with the revision from which an edit started.
// Collections use stable IDs. Media and text metadata must travel with the content.
function same(a, b) {
  if (a === b) return true
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false
  if (Array.isArray(a) !== Array.isArray(b)) return false
  const keys = Object.keys(a)
  return keys.length === Object.keys(b).length && keys.every((k) => Object.hasOwn(b, k) && same(a[k], b[k]))
}
const names = {
  x: 'Position X',
  y: 'Position Y',
  width: 'Breite',
  height: 'Höhe',
  fill: 'Farbe',
  text: 'Text',
  src: 'Bild',
  name: 'Name',
  fontSize: 'Schriftgröße',
  rotation: 'Drehung',
  opacity: 'Deckkraft',
  visible: 'Sichtbar',
  locked: 'Gesperrt',
  background: 'Hintergrund',
  order: 'Reihenfolge',
  link: 'Link',
  resolved: 'Erledigt',
  anchor: 'Markierung',
}
const groups = [
  ['text', 'runs'],
  ['src', 'naturalWidth', 'naturalHeight', 'qr', 'svg', 'frame', 'retouch'],
  ['bold', 'fontWeight'],
  ['direction', 'align'],
]
const object = (v) => v && typeof v === 'object' && !Array.isArray(v)
export function merge(base, mine, theirs, choices = []) {
  const conflicts = []
  function decision(label, a, b) {
    const i = conflicts.length
    conflicts.push({ label, mine: a, theirs: b })
    return choices[i] === 'theirs' ? b : a
  }
  function pick(old, a, b, label, key) {
    if (same(a, b) || same(b, old)) return a
    if (same(a, old)) return b
    if (
      ['pages', 'elements', 'comments'].includes(key) &&
      [old, a, b].every((v) => v === undefined || Array.isArray(v))
    )
      return list(old || [], a || [], b || [], label, key)
    if (object(old) && object(a) && object(b)) return record(old, a, b, label)
    return decision(label, a, b)
  }
  function list(old, a, b, label, key) {
    const [prev, left, right] = [old, a, b].map((entries) => new Map(entries.map((v) => [v.id, v])))
    const retained = (map) => [...map.keys()].filter((id) => prev.has(id) && left.has(id) && right.has(id))
    const prior = retained(prev),
      mine = retained(left),
      theirs = retained(right)
    const order = pick(prior, mine, theirs, label + ' · Reihenfolge', 'order')
    const ids = [...order]
    for (const map of [left, right]) {
      let last = -1
      for (const id of map.keys()) {
        const index = ids.indexOf(id)
        if (index < 0) {
          ids.splice(last + 1, 0, id)
          last++
        } else last = index
      }
    }
    const result = []
    for (const id of ids) {
      const x = left.get(id),
        y = right.get(id),
        v = x || y
      const title =
        key === 'pages'
          ? 'Seite ' + (result.length + 1)
          : key === 'comments'
            ? 'Kommentar von ' + v.author
            : v.name || v.text?.slice(0, 30) || 'Ebene ' + (result.length + 1)
      const item = pick(prev.get(id), x, y, label + ' · ' + title, 'entry')
      if (item !== undefined) result.push(item)
    }
    // A reply written concurrently with "resolve" must remain visible for review.
    if (key === 'comments') {
      const unseen = new Set()
      for (const item of result) {
        if (!item.reply || prev.has(item.id)) continue
        if (
          (!left.has(item.id) && left.get(item.reply)?.resolved) ||
          (!right.has(item.id) && right.get(item.reply)?.resolved)
        )
          unseen.add(item.reply)
      }
      return result.map((c) => (c.resolved && unseen.has(c.id) ? { ...c, resolved: false } : c))
    }
    return result
  }
  function record(old, a, b, label) {
    const result = Object.create(null)
    const keys = new Set([...Object.keys(a), ...Object.keys(b)])
    if (a.type && a.type === b.type) {
      for (const fields of groups) {
        if (!keys.has(fields[0])) continue
        const part = (obj) =>
          Object.fromEntries(fields.filter((k) => obj[k] !== undefined).map((k) => [k, obj[k]]))
        const before = part(old),
          left = part(a),
          right = part(b)
        const val =
          same(left, right) || same(right, before)
            ? left
            : same(left, before)
              ? right
              : decision(label + ' · ' + names[fields[0]], left, right)
        Object.assign(result, val)
        fields.forEach((k) => keys.delete(k))
      }
    }
    for (const key of keys) {
      if (['__proto__', 'constructor', 'prototype'].includes(key)) continue
      const description = ['pages', 'elements', 'comments'].includes(key)
        ? label
        : label + ' · ' + (names[key] || key)
      const val = pick(old[key], a[key], b[key], description, key)
      if (val !== undefined) result[key] = val
    }
    return { ...result }
  }
  return { doc: record(base, mine, theirs, 'Design'), conflicts }
}
