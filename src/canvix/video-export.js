// Adapter for the Canvix presentation and PDF writers.
import { decode, nodeFor } from '../render.js'
export function buildKonvaNode(element) {
  return nodeFor(element, 1.5)
}
export async function collectImages(pages) {
  const images = new Map()
  for (const page of pages)
    for (const e of page.elements) {
      if (e.visible && e.type === 'image' && !images.has(e.src)) images.set(e.src, await decode(e.src))
    }
  return images
}
