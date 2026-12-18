// The flattened image is still e.src. Only the retouch dialog replays the
// source and these brush paths, so ordinary rendering and export stay cheap.
const uint = (n, min, max) => Number.isInteger(n) && n >= min && n <= max
const fields = (item, allowed) =>
  item &&
  typeof item === 'object' &&
  !Array.isArray(item) &&
  Object.keys(item).every((k) => allowed.includes(k))

export const strokeLimit = 150
export const pointLimit = 60000
export function validRetouch(data) {
  if (
    !fields(data, ['source', 'duo', 'strokes']) ||
    typeof data.source !== 'string' ||
    data.source.length > 30000000 ||
    !/^data:image\/(png|jpeg|webp);base64,[a-z0-9+/]+=*$/i.test(data.source) ||
    !Array.isArray(data.strokes) ||
    data.strokes.length > strokeLimit ||
    (data.duo !== undefined &&
      (!Array.isArray(data.duo) ||
        data.duo.length !== 2 ||
        !data.duo.every((c) => typeof c === 'string' && /^#[a-f0-9]{6}$/i.test(c))))
  )
    return false
  let points = 0
  for (const stroke of data.strokes) {
    if (
      !fields(stroke, ['tool', 'size', 'pixel', 'path']) ||
      !['pixel', 'heal', 'restore'].includes(stroke.tool) ||
      !uint(stroke.size, 1, 600) ||
      !uint(stroke.pixel, 2, 180) ||
      !Array.isArray(stroke.path) ||
      !stroke.path.length ||
      stroke.path.length % 2 ||
      (points += stroke.path.length / 2) > pointLimit ||
      !stroke.path.every((n) => uint(n, 0, 4095))
    )
      return false
  }
  return true
}
