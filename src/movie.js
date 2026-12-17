import { paint } from './render.js'
import { loadClip } from './clips.js'
import { animateElementAt } from './canvix/animations.ts'

function recorderType() {
  return ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'].find((t) =>
    window.MediaRecorder?.isTypeSupported(t),
  )
}
export function filmSize(doc) {
  const ratio = Math.min(1, 1440 / Math.max(doc.width, doc.height))
  return [doc.width, doc.height].map((n) => Math.max(2, Math.round((n * ratio) / 2) * 2))
}
export async function play(doc, screen, signal, progress, record = false, silent = false) {
  const type = recorderType()
  if (record && (!type || !screen.captureStream))
    throw Error('Dieser Browser unterstützt keine Filmaufnahme.')
  const [w, h] = filmSize(doc)
  screen.width = w
  screen.height = h
  const ctx = screen.getContext('2d', { alpha: false })
  const total = doc.pages.reduce((s, p) => s + (p.duration || 4), 0)
  const media = doc.pages.flatMap((p) =>
    p.elements.filter((e) => e.visible && ['audio', 'video'].includes(e.type)),
  )
  const audio = !silent && media.some((e) => e.volume > 0) ? new AudioContext() : null
  const gains = new Map(),
    music = media.filter((e) => e.soundtrack)
  const clips = new Map(),
    parts = []
  let recorder, stream, done, content
  try {
    if (audio) await audio.resume()
    const output = record ? audio?.createMediaStreamDestination() : audio?.destination
    for (const e of media) {
      signal.throwIfAborted()
      const clip = await loadClip(e.src)
      clips.set(e, clip)
      if (e.volume && audio) {
        const source = audio.createMediaElementSource(clip),
          gain = audio.createGain()
        gain.gain.value = e.volume
        gains.set(e, gain)
        source.connect(gain)
        gain.connect(output)
      } else clip.muted = true
      if (e.trimStart) clip.currentTime = e.trimStart
    }
    if (record) {
      stream = screen.captureStream(30)
      if (output) stream.addTrack(output.stream.getAudioTracks()[0])
      recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 6000000 })
      recorder.ondataavailable = (ev) => {
        if (ev.data.size) parts.push(ev.data)
      }
      done = new Promise((resolve) => {
        recorder.onstop = () => resolve()
        recorder.onerror = () => resolve(Error('Aufnahme fehlgeschlagen.'))
      })
    }
    let elapsed = 0,
      previous
    for (const e of music) await clips.get(e).play()
    for (const [i, page] of doc.pages.entries()) {
      signal.throwIfAborted()
      const duration = page.duration || 4,
        scale = w / doc.width
      const scene = paint(doc, page, scale)
      content = scene.content
      const layers = []
      for (const e of page.elements) {
        if (!e.visible || e.soundtrack) continue
        const n = scene.nodes.get(e.id),
          clip = clips.get(e)
        if (clip) {
          if (n) n.getChildren()[0].image(clip)
          await clip.play()
        }
        if (n || clip) layers.push({ e, n, clip, x: n?.x(), y: n?.y() })
      }
      if (record && !i) recorder.start(500)
      const start = performance.now()
      await new Promise((resolve, reject) => {
        function frame(now) {
          try {
            signal.throwIfAborted()
            if (record && recorder.state === 'inactive') throw Error('Aufnahme unterbrochen.')
            const t = Math.max(0, (now - start) / 1000)
            for (const { e, n, clip, x, y } of [
              ...layers,
              ...music.map((e) => ({ e, clip: clips.get(e) })),
            ]) {
              if (clip && e.fadeOut && gains.has(e)) {
                const left = Math.min(
                  e.loop ? Infinity : e.trimEnd - clip.currentTime,
                  (e.soundtrack ? total - elapsed : duration) - t,
                )
                gains.get(e).gain.value = e.volume * Math.max(0, Math.min(1, left / e.fadeOut))
              }
              if (clip && clip.currentTime >= e.trimEnd - 0.01) {
                if (e.loop) {
                  clip.currentTime = e.trimStart
                  clip.play().catch(reject)
                } else clip.pause()
              }
              if (!n || !e.animation) continue
              const a = animateElementAt(e, t)
              n.setAttrs({
                x: x + a.dx + (e.width * 0.5 - n.offsetX()) * (1 - a.scaleX),
                y: y + a.dy + (e.height * 0.5 - n.offsetY()) * (1 - a.scaleY),
                opacity: e.opacity * a.opacity,
                scaleX: a.scaleX * a.reveal,
                scaleY: a.scaleY,
                rotation: e.rotation + a.rotation,
              })
            }
            const image = content.toCanvas({
              x: 0,
              y: 0,
              width: doc.width,
              height: doc.height,
              pixelRatio: scale,
            })
            const mix = page.transition && previous ? Math.min(1, t / page.transition.duration) : 1
            if (mix < 1) ctx.drawImage(previous, 0, 0)
            const slide = page.transition?.kind === 'slide'
            ctx.globalAlpha = slide ? 1 : mix
            ctx.drawImage(image, slide ? w * (1 - mix) : 0, 0, w, h)
            ctx.globalAlpha = 1
            image.width = 0
            progress(Math.min(total, elapsed + t), total)
            if (t < duration) requestAnimationFrame(frame)
            else resolve()
          } catch (err) {
            reject(err)
          }
        }
        frame(start)
      })
      for (const { clip } of layers) clip?.pause()
      content.destroy()
      content = null
      elapsed += duration
      if (i < doc.pages.length - 1) {
        previous ??= document.createElement('canvas')
        previous.width = w
        previous.height = h
        previous.getContext('2d').drawImage(screen, 0, 0)
      }
    }
    if (record) {
      recorder.stop()
      const err = await done
      if (err || !parts.length) throw err || Error('Keine Videodaten empfangen.')
      return new Blob(parts, { type: type.split(';')[0] })
    }
  } finally {
    if (recorder?.state === 'recording') recorder.stop()
    content?.destroy()
    stream?.getTracks().forEach((t) => t.stop())
    for (const clip of clips.values()) {
      clip.pause()
      clip.removeAttribute('src')
      clip.load()
    }
    if (audio) await audio.close()
  }
}
