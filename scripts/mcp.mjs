import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { z } from 'zod'
import { build } from 'esbuild'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const { outputFiles } = await build({
  stdin: {
    contents:
      "export * from './src/drafts.js';export * from './src/business.js';export * from './src/designs.js';export * from './src/model.js'",
    resolveDir: root,
  },
  bundle: true,
  format: 'esm',
  write: false,
  platform: 'node',
  minify: true,
})
const api = await import(
  'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64')
)
const server = new McpServer({ name: 'cdesign', version: '2.0.0' })
function tool(name, description, inputSchema, run) {
  server.registerTool(
    name,
    { description, inputSchema, annotations: { readOnlyHint: true, openWorldHint: false } },
    async (args) => {
      try {
        return { content: [{ type: 'text', text: JSON.stringify(run(args)) }] }
      } catch (error) {
        return { isError: true, content: [{ type: 'text', text: error.message }] }
      }
    },
  )
}
function preview(draft) {
  const doc = api.fromDraft(draft)
  const url = 'https://godmodeai2025.github.io/CDESIGN/#draft=' + encodeURIComponent(JSON.stringify(draft))
  return {
    draft,
    issues: api.checkDesign(doc),
    pages: doc.pages.length,
    ...(url.length <= 16000 ? { url } : { save: 'Save draft as JSON and open it in CDESIGN.' }),
  }
}
tool(
  'search_templates',
  'Find local CDESIGN templates and their fillable text fields.',
  { query: z.string().max(500) },
  ({ query }) =>
    api
      .recommend(query)
      .map(({ slug, name, width, height, fields }) => ({ slug, name, width, height, fields })),
)
tool(
  'fill_template',
  'Create a CDESIGN project JSON. Save the project object as a .cdesign.json file to open it.',
  { slug: z.string().max(128), fields: z.record(z.string().max(50), z.string().max(500)).optional() },
  ({ slug, fields }) => {
    const t = api.library.find((t) => t.slug === slug)
    if (!t) throw Error('Unknown template')
    const doc = api.instantiate(t, {
      ...Object.fromEntries((t.fields || []).map((f) => [f.key, f.example])),
      ...fields,
    })
    return { project: JSON.parse(api.serialize(doc)), issues: api.checkDesign(doc) }
  },
)
tool(
  'design',
  'Create an editable draft with a preview link. Line one is a headline, optional next line a subtitle.',
  { prompt: z.string().min(1).max(500) },
  ({ prompt }) => preview(api.compose(prompt)),
)
tool(
  'review_draft',
  'Replay and check an edited OpenTempl v1 draft. Use start {width,height} and ops. Page p1, add text, shape or line. IDs n1, n2, etc. Use solid hex colours. Example ' +
    JSON.stringify(api.example),
  {
    draft: z.object({
      v: z.literal(1),
      title: z.string().max(150).optional(),
      start: z.object({ width: z.number(), height: z.number() }),
      ops: z.array(z.record(z.string(), z.unknown())).max(400),
    }),
  },
  ({ draft }) => preview(draft),
)
await server.connect(new StdioServerTransport())
