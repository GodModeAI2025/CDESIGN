// Offsets in text runs and textarea selections use UTF-16 code units.
// Map both endpoints through each replacement in original document order.
export function editText(element, edits) {
  const before = element.text
  let cursor = 0,
    next = ''
  for (const [from, to, value] of edits) {
    next += before.slice(cursor, from) + value
    cursor = to
  }
  element.text = next + before.slice(cursor)
  if (!element.runs?.length) return
  function map(pos, end) {
    let shift = 0
    for (const [from, to, value] of edits) {
      if (pos < from || (pos === from && (end || from !== to))) break
      if (pos < to) return from + shift + (end ? value.length : 0)
      shift += value.length - (to - from)
    }
    return Math.max(0, Math.min(element.text.length, pos + shift))
  }
  element.runs = element.runs
    .map((r) => ({ ...r, start: map(r.start, false), end: map(r.end, true) }))
    .filter((r) => r.end > r.start)
  if (!element.runs.length) delete element.runs
}
export function updateText(element, next) {
  if (element.text === next) return
  const old = element.text
  // Preserve all marked ranges if the text was wrapped in a single action.
  const inside = old ? next.indexOf(old) : -1
  if (inside > 0 && inside + old.length < next.length) {
    return editText(element, [
      [0, 0, next.slice(0, inside)],
      [old.length, old.length, next.slice(inside + old.length)],
    ])
  }
  let i = 0,
    j = 0
  while (i < old.length && old[i] === next[i]) i++
  while (j < Math.min(old.length, next.length) - i && old[old.length - j - 1] === next[next.length - j - 1])
    j++
  editText(element, [[i, old.length - j, next.slice(i, next.length - j)]])
}
