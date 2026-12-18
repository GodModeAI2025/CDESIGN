import { onDevice } from './local-models.js'
import { projects, assets, typography, kits } from './workspace.js'
import { combine, paths, qr, editQr, editSvg, link, rich, find, cells } from './drawing.js'
import { timeline, voice, present } from './media3.js'
import { plugins, team } from './sharing.js'
import { photo, vision, generate, editAI, translate } from './intelligence.js'
export { broadcast } from './sharing.js'
import { aiSettings } from './ai-settings.js'
import { variants, copyFormat, pasteFormat, frame, fillFrame } from './reuse.js'
import { creative } from './creative6.js'
import { retouch } from './retouch6.js'
const tools = {
  creative,
  retouch,
  onDevice,
  variants,
  copyFormat,
  pasteFormat,
  frame,
  fillFrame,
  aiSettings,
  plugins,
  team,
  photo,
  vision,
  generate,
  editAI,
  translate,
  timeline,
  voice,
  present,
  boolean: combine,
  path: paths,
  qr,
  editQr,
  editSvg,
  link,
  rich,
  find,
  cells,
  projects,
  assets,
  fonts: typography,
  kits,
}
export function pro(key, ctx) {
  if (!Object.hasOwn(tools, key)) throw Error('Dieses Werkzeug ist nicht verfügbar. Bitte lade CDESIGN neu.')
  return tools[key](ctx)
}
