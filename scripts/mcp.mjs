import { renderProject } from './render-project.mjs'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { z } from 'zod'
import { build } from 'esbuild'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const { outputFiles } = await build({
  stdin: {
    contents:
      "export * from './src/ops.js';export * from './src/drafts.js';export * from './src/business.js';export * from './src/designs.js';export * from './src/model.js'",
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
const server = new McpServer({ name: 'cdesign', version: '4.0.0' })
function tool(name, description, inputSchema, run) {
  server.registerTool(
    name,
    { description, inputSchema, annotations: { readOnlyHint: true, openWorldHint: false } },
    async (args) => {
      try {
        const result = await run(args)
        if (name === 'preview_project')
          return { content: [{ type: 'image', mimeType: 'image/png', data: result }] }
        return { content: [{ type: 'text', text: JSON.stringify(result) }] }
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
const project = z.record(z.string(), z.unknown())
const page = z.number().int().min(0).max(99).default(0)
function open(raw) {
  const json = JSON.stringify(raw)
  if (Buffer.byteLength(json) > 12000000) throw Error('MCP project exceeds 12 MB.')
  return api.parseProject(json)
}
tool(
  'inspect_project',
  'Inspect pages and layers in an existing CDESIGN JSON project. Page numbers start at zero.',
  { project },
  ({ project }) => {
    const d = open(project)
    return {
      name: d.name,
      width: d.width,
      height: d.height,
      pages: d.pages.map((p, index) => ({
        index,
        label: p.label,
        hidden: p.hidden,
        notes: p.notes,
        elements: p.elements.map(({ src, ...e }) => e),
      })),
      issues: api.checkDesign(d),
    }
  },
)
tool(
  'edit_project',
  'Apply validated changes to unlocked layers and return the new project with an undo snapshot.',
  {
    project,
    changes: z
      .array(z.object({ page, id: z.string(), set: z.record(z.string(), z.unknown()) }))
      .min(1)
      .max(1000),
  },
  ({ project, changes }) => {
    const doc = open(project)
    const result = api.applyOperations(doc, changes)
    return { project: JSON.parse(api.serialize(result)), undo: JSON.parse(api.serialize(doc)) }
  },
)
tool(
  'undo_project',
  'Restore the undo snapshot returned by edit_project.',
  { undo: project },
  ({ undo }) => ({ project: JSON.parse(api.serialize(open(undo))) }),
)
tool(
  'preview_project',
  'Render a visible page of an existing project as an offline PNG preview.',
  { project, page },
  ({ project, page }) => {
    const doc = open(project)
    if (!doc.pages[page] || doc.pages[page].hidden) throw Error('Select a visible page.')
    return renderProject(api.serialize(doc), 'png', page)
  },
)
tool(
  'export_project',
  'Render an existing design locally. Return base64 bytes. Document formats include all visible pages.',
  { project, page, type: z.enum(['png', 'jpeg', 'webp', 'svg', 'pdf', 'vectorpdf', 'pptx']) },
  async ({ project, page, type }) => {
    const doc = open(project)
    if (!doc.pages[page] || doc.pages[page].hidden) throw Error('Select a visible page.')
    return { type, data: await renderProject(api.serialize(doc), type, page) }
  },
)
await server.connect(new StdioServerTransport())
