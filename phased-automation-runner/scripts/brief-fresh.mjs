#!/usr/bin/env node
// Says whether a stage brief is still current: whether any line range it read changed since the
// commit it was written at.
//
//   node brief-fresh.mjs --repo DIR --brief FILE
//
// The brief's first line is
//   <!-- brief {"stage":"S02","commit":"<sha>","reads":[{"path":"docs/a.md","lines":[[10,50],[90,120]]},{"path":"AGENTS.md"}]} -->
// with repo-relative paths and line numbers as they were at that commit. A read without `lines`
// covers the whole file.
//
// Prints one JSON object: { fresh, stage, stale: [{ path, reason }] }.
// Exit codes: 0 fresh; 1 stale (or no usable header: write the brief again); 2 bad arguments.

import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'

const out = (obj, code) => { process.stdout.write(`${JSON.stringify(obj)}\n`); process.exit(code) }
const argv = process.argv.slice(2)
const opt = (name) => { const i = argv.indexOf(`--${name}`); return i >= 0 ? argv[i + 1] : undefined }
const repo = opt('repo')
const brief = opt('brief')
if (!repo || !brief) out({ fresh: false, error: 'usage: brief-fresh.mjs --repo DIR --brief FILE' }, 2)
if (!existsSync(brief)) out({ fresh: false, stale: [{ path: brief, reason: 'brief does not exist' }] }, 1)

const first = readFileSync(brief, 'utf8').split(/\r?\n/, 1)[0]
const m = first.match(/^<!--\s*brief\s+(\{.*\})\s*-->\s*$/)
let head
try { head = m && JSON.parse(m[1]) } catch { head = null }
if (!head || !head.commit || !Array.isArray(head.reads)) out({ fresh: false, stale: [{ path: brief, reason: 'no usable header line' }] }, 1)

const git = (...a) => spawnSync('git', ['-C', repo, '-c', 'core.quotepath=off', ...a], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
if (git('cat-file', '-e', `${head.commit}^{commit}`).status !== 0) out({ fresh: false, stage: head.stage, stale: [{ path: '', reason: `commit ${head.commit} not found` }] }, 1)

const stale = []
for (const r of head.reads) {
  if (!r || typeof r.path !== 'string') { stale.push({ path: String(r?.path), reason: 'bad read entry' }); continue }
  const d = git('diff', '-U0', '--no-ext-diff', '--no-renames', head.commit, 'HEAD', '--', r.path)
  if (d.status !== 0) { stale.push({ path: r.path, reason: `git diff failed: ${d.stderr.trim()}` }); continue }
  if (!d.stdout.trim()) continue
  if (/^deleted file mode/m.test(d.stdout)) { stale.push({ path: r.path, reason: 'file deleted' }); continue }
  const ranges = Array.isArray(r.lines) ? r.lines : null
  if (!ranges) { stale.push({ path: r.path, reason: 'file changed (read whole)' }); continue }
  // Old-side hunk ranges: "-s,n" covers s..s+n-1; n=0 is an insertion after line s.
  const hunks = [...d.stdout.matchAll(/^@@ -(\d+)(?:,(\d+))? \+\d+(?:,\d+)? @@/gm)].map((h) => {
    const s = Number(h[1]); const n = h[2] === undefined ? 1 : Number(h[2])
    return n === 0 ? [s, s] : [s, s + n - 1]
  })
  const hit = hunks.find(([hs, he]) => ranges.some(([a, b]) => hs <= b && he >= a))
  if (hit) stale.push({ path: r.path, reason: `lines ${hit[0]}-${hit[1]} changed` })
}
out({ fresh: stale.length === 0, stage: head.stage, stale }, stale.length === 0 ? 0 : 1)
