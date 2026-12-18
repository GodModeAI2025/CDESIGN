import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { merge } from '../src/merge.js'

const result = await build({ entryPoints: ['src/model.js'], bundle: true, format: 'esm', write: false })
const { blank, serialize, parseProject } = await import(
  'data:text/javascript;base64,' + Buffer.from(result.outputFiles[0].contents).toString('base64')
)
const doc = blank(720, 480)
const root = { id: 'a', page: doc.pages[0].id, time: 1, author: 'Mara', message: 'Bitte prüfen' }
const reply = { ...root, id: 'b', reply: 'a', message: 'Erledigt?' }
const reopen = (...comments) => parseProject(serialize({ ...doc, comments })).comments

test('Older page comments and replies, resolved threads and fallback coordinates survive a file round trip', () => {
  const anchor = { x: 0.5, y: 1, element: 'removed' }
  const copy = reopen(root, reply, { ...root, id: 'c', anchor, resolved: true })
  assert.equal(copy[0].anchor, undefined)
  assert.equal(copy[1].reply, 'a')
  assert.deepEqual(copy[2].anchor, anchor)
  assert.equal(copy[2].resolved, true)
  for (const anchor of [
    null,
    { x: 1.5, y: 1 },
    { x: 0, y: -1 },
    { x: 0, y: '1' },
    { x: 0, y: 0, element: 42 },
  ])
    assert.throws(() => reopen({ ...root, anchor }))
  assert.throws(() => reopen({ ...root, resolved: 'true' }))
})
test('Concurrent replies survive and a reply that crossed a resolution reopens its thread', () => {
  const base = { comments: [root] }
  const posted = { comments: [root, reply] }
  const closed = { comments: [{ ...root, resolved: true }] }
  for (const [a, b] of [
    [posted, closed],
    [closed, posted],
  ]) {
    const { doc, conflicts } = merge(base, a, b)
    assert.equal(conflicts.length, 0)
    assert.equal(doc.comments[0].resolved, false)
    assert.equal(doc.comments[1].reply, root.id)
  }
  const also = { comments: [root, { ...reply, id: 'c' }] }
  assert.deepEqual(new Set(merge(base, posted, also).doc.comments.map((c) => c.id)), new Set(['a', 'b', 'c']))
  const seen = { comments: [closed.comments[0], reply] }
  assert.equal(merge(base, seen, posted).doc.comments[0].resolved, true)
})
