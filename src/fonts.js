const loaded = new Map()
export async function loadFonts(fonts = []) {
  for (const f of fonts) {
    const old = loaded.get(f.family)
    if (old?.src === f.src) continue
    const face = await new FontFace(f.family, 'url(' + f.src + ')').load()
    if (old) document.fonts.delete(old.face)
    document.fonts.add(face)
    loaded.set(f.family, { src: f.src, face })
  }
}
