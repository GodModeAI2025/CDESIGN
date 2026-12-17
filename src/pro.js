import { projects, assets, typography, kits } from './workspace.js'
import { combine, paths, qr, rich, find, cells } from './drawing.js'
import { timeline, voice, present } from './media3.js'
import { plugins, team } from './sharing.js'
import { photo, vision, generate, editAI, translate } from './intelligence.js'
export { broadcast } from './sharing.js'
import { aiSettings } from './ai-settings.js'
const tools = {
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
  rich,
  find,
  cells,
  projects,
  assets,
  fonts: typography,
  kits,
}
export function pro(key, ctx) {
  return tools[key](ctx)
}
