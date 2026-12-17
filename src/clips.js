export function loadClip(src) {
  return new Promise((resolve, reject) => {
    const el = document.createElement(src.startsWith('data:video/') ? 'video' : 'audio')
    el.playsInline = true
    el.preload = 'auto'
    const finish = () => {
      clearTimeout(timer)
      el.onloadeddata = null
      el.onerror = null
    }
    const fail = () => {
      finish()
      reject(Error('Mediendatei oder Codec wird nicht unterstützt.'))
    }
    const timer = setTimeout(fail, 15000)
    el.onloadeddata = () => {
      finish()
      resolve(el)
    }
    el.onerror = fail
    el.src = src
  })
}
