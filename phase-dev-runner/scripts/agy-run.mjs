#!/usr/bin/env node
// Runs Antigravity (agy) for phase-dev-runner's code-writing step. See ../references/antigravity-coding.md.
//
//   node agy-run.mjs check   [--review-model ID] [--code-model ID]
//   node agy-run.mjs review  --cwd DIR --brief FILE [--model ID] [--timeout SEC] [--stall MIN] [--activity FILE]
//   node agy-run.mjs code    --cwd DIR --brief FILE [--model ID] [--timeout SEC] [--stall MIN] [--activity FILE] [--conversation ID]
//   node agy-run.mjs verify  --cwd DIR --brief FILE --schema FILE [--allow CMD ...] [--model ID] [--timeout SEC] [--stall MIN] [--activity FILE]
//   node agy-run.mjs restore --cwd DIR --snapshot DIR [--file PATH ...]
//
// review runs read-only (--mode plan) and returns test concerns; code runs with --mode
// accept-edits, which lets agy edit files inside DIR. Neither gets shell commands approved:
// headless agy soft-denies them and notes it on stderr, returned here as `stderr`.
// verify (Antigravity standing in for Codex as reviewer or verifier) runs in agy's default mode
// with per-run settings: it may run only the exact commands given with --allow, plus read-only
// git (status, diff, log, show), and may not write files. A command outside that list is denied
// and ends agy's turn, which comes back as a failure listing it in `denied`. Its brief goes in
// the prompt (at most 24,000 characters), so that agy runs commands in DIR.
// No permission-bypass flag is ever passed.
//
// agy streams its progress (stream-json). A call is stopped only when agy shows no activity for
// --stall minutes (default 20), or at the hard limit --timeout (default review 3600 s, code and
// verify 5400 s); a long call that keeps working is left to finish. --activity FILE (or the
// AGY_ACTIVITY environment variable) receives the stream as it arrives, so a watcher can see what
// agy is doing.
//
// Before each review, code, or verify call, every file in DIR that differs from HEAD (modified,
// untracked, or an ignored file) is copied to a snapshot folder agy cannot reach. Afterwards
// `changed` lists every file whose content differs from before the call, whether the call
// succeeded or not. `restore` puts the listed files back as they were before the call (from
// the snapshot, from HEAD, or by deleting a file the call created), then deletes the snapshot;
// with no --file it only deletes the snapshot.
//
// Prints one JSON object on stdout.
//   check:       { ok, wanted, missing, available, error? }
//   review/code/verify: { ok, model, conversation_id, result, changed, snapshot, stderr, denied, error, quota, usage, duration_seconds }
//   (verify's `changed` ignores git-ignored files, since tests write caches there)
//   restore:     { ok, restored, error? }
// Exit codes: 0 ok; 2 bad arguments; 3 Antigravity unavailable, failed, timed out, or gave no
// structured result (the caller writes the code itself instead).

import { spawn, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { appendFileSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { killTree } from './kill-tree.mjs'

export const DEFAULTS = { review: 'gemini-4-carbon-medium', code: 'gemini-4-neon-high', verify: 'gemini-4-carbon-high' }
// When the model's quota runs out, review and code retry once on this model, which Antigravity
// bills to a separate quota. verify has none: it stands in for Codex, and a Claude model there
// adds nothing over the workflow's own Claude fallback verifier. --fallback-model none disables it.
export const FALLBACKS = { review: 'claude-sonnet-5-5-high', code: 'claude-sonnet-5-5-high', verify: null }
const HERE = dirname(fileURLToPath(import.meta.url))
const SCHEMA = {
  review: resolve(HERE, '../references/agy-review.schema.json'),
  code: resolve(HERE, '../references/agy-code.schema.json'),
}
const MODE = { review: 'plan', code: 'accept-edits', verify: null }
const READONLY_GIT = 'command(regex:git (status|diff|log|show)( .*)?)'
const FLAGS = {
  check: ['review-model', 'code-model'],
  review: ['cwd', 'brief', 'model', 'timeout', 'stall', 'activity', 'fallback-model'],
  code: ['cwd', 'brief', 'model', 'timeout', 'stall', 'activity', 'conversation', 'fallback-model'],
  verify: ['cwd', 'brief', 'model', 'timeout', 'stall', 'activity', 'schema', 'allow'],
  restore: ['cwd', 'snapshot', 'file'],
}

const print = (obj, code) => { process.stdout.write(`${JSON.stringify(obj, null, 2)}\n`); process.exit(code) }
const bad = (msg) => print({ ok: false, error: msg }, 2)

export function parseArgs(argv) {
  const out = { _: [], file: [], allow: [] }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (!a.startsWith('--')) { out._.push(a); continue }
    const v = argv[i + 1]
    if (v === undefined || v.startsWith('--')) throw new Error(`${a} needs a value`)
    const k = a.slice(2)
    if (k === 'file' || k === 'allow') out[k].push(v)
    else out[k] = v
    i++
  }
  return out
}

export const isQuota = (text) => /quota|rate.?limit|resource.?exhausted|\b429\b|usage limit/i.test(text ?? '')

// ---- check ------------------------------------------------------------------------------

export const parseModels = (stdout) => stdout.split(/\r?\n/)
  .map((l) => l.trim().split(/\s+/)[0])
  .filter((id) => id && /^[a-z0-9][a-z0-9.-]*-[a-z0-9.-]+$/i.test(id) && !/^fetching$/i.test(id))

function check(a) {
  const r = spawnSync('agy', ['models'], { encoding: 'utf8', timeout: 120_000, windowsHide: true })
  if (r.error || r.status !== 0) print({ ok: false, error: `agy models failed: ${r.error?.message ?? r.stderr}`, quota: isQuota(`${r.stderr}`) }, 3)
  const available = parseModels(r.stdout)
  if (available.length === 0) print({ ok: false, error: `could not read the model list from agy models: ${r.stdout.slice(0, 500)}` }, 3)
  const wanted = [a['review-model'] ?? DEFAULTS.review, a['code-model'] ?? DEFAULTS.code]
  const missing = wanted.filter((m) => !available.includes(m))
  print({ ok: missing.length === 0, wanted, missing, available }, missing.length ? 3 : 0)
}

// ---- snapshot of the worktree -------------------------------------------------------------

const git = (cwd, args) => spawnSync('git', args, { cwd, encoding: 'buffer', maxBuffer: 256 * 1024 * 1024, windowsHide: true })
const LARGE = 50 * 1024 * 1024
// Content hash of a file; a file over 50 MB is compared by size and modification time and is
// not copied into the snapshot, so it cannot be restored.
const hashFile = (p) => {
  if (!existsSync(p) || !statSync(p).isFile()) return 'absent'
  const st = statSync(p)
  return st.size > LARGE ? `large:${st.size}:${st.mtimeMs}` : createHash('sha1').update(readFileSync(p)).digest('hex')
}

// Paths that differ from HEAD: modified, deleted, untracked, and ignored files (an ignored
// directory, such as node_modules, is listed by git as one entry and is not hashed).
export function dirtyPaths(cwd, ignored = true) {
  const r = git(cwd, ['status', '--porcelain=v1', '-z', '-uall', ...(ignored ? ['--ignored=matching'] : [])])
  if (r.status !== 0) throw new Error(`git status failed in ${cwd}: ${r.stderr.toString()}`)
  const parts = r.stdout.toString('utf8').split('\0').filter(Boolean)
  const out = []
  for (let i = 0; i < parts.length; i++) {
    const code = parts[i].slice(0, 2)
    const path = parts[i].slice(3)
    if (!path.endsWith('/')) out.push(path)
    if (code[0] === 'R' || code[0] === 'C') { out.push(parts[i + 1]); i++ }
  }
  return [...new Set(out)]
}

export function takeSnapshot(cwd, ignored = true) {
  const dir = mkdtempSync(join(tmpdir(), 'agy-snap-'))
  const state = {}
  for (const p of dirtyPaths(cwd, ignored)) {
    const full = join(cwd, p)
    state[p] = hashFile(full)
    if (state[p] !== 'absent' && !state[p].startsWith('large:')) { mkdirSync(dirname(join(dir, 'files', p)), { recursive: true }); copyFileSync(full, join(dir, 'files', p)) }
  }
  return { dir, state, ignored }
}

// Files whose content differs from the snapshot. A path absent from the snapshot was equal to
// HEAD before the call, so any appearance in the dirty list now means the call changed it.
export function changedSince(cwd, snap) {
  const now = dirtyPaths(cwd, snap.ignored ?? true)
  const paths = new Set([...Object.keys(snap.state), ...now])
  return [...paths].filter((p) => {
    const after = hashFile(join(cwd, p))
    return p in snap.state ? snap.state[p] !== after : true
  }).sort()
}

function restore(a) {
  if (!a.cwd || !a.snapshot) bad('restore needs --cwd and --snapshot')
  const cwd = resolve(a.cwd)
  const stateFile = join(a.snapshot, 'state.json')
  if (!existsSync(stateFile)) bad(`not a snapshot folder: ${a.snapshot}`)
  const state = JSON.parse(readFileSync(stateFile, 'utf8'))
  const restored = []
  try {
    for (const p of a.file) {
      const full = join(cwd, p)
      if (p in state) {
        if (state[p] === 'absent') rmSync(full, { force: true })
        else if (state[p].startsWith('large:')) throw new Error(`${p} is over 50 MB and was not saved in the snapshot`)
        else { mkdirSync(dirname(full), { recursive: true }); copyFileSync(join(a.snapshot, 'files', p), full) }
      } else if (git(cwd, ['cat-file', '-e', `HEAD:${p}`]).status === 0) {
        const r = git(cwd, ['restore', '--source=HEAD', '--worktree', '--', p])
        if (r.status !== 0) throw new Error(`git restore ${p} failed: ${r.stderr.toString()}`)
      } else {
        rmSync(full, { force: true })
      }
      restored.push(p)
    }
  } catch (e) {
    print({ ok: false, restored, error: e.message }, 3)
  }
  rmSync(a.snapshot, { recursive: true, force: true })
  print({ ok: true, restored }, 0)
}

// ---- review / code ------------------------------------------------------------------------

// Run agy. Stop it, with every process it started, when its stream has been silent for
// stallMs or the call has run for capMs; otherwise let it finish.
function runAgy(args, cwd, capMs, stallMs, activity) {
  return new Promise((done) => {
    const child = spawn('agy', args, { cwd, windowsHide: true })
    const started = Date.now()
    let last = started
    let lastLine = ''
    let stdout = ''
    let stderr = ''
    let timedOut = false
    let stalled = false
    const note = (d) => { last = Date.now(); if (activity) try { appendFileSync(activity, d) } catch {} }
    child.stdout.on('data', (d) => {
      stdout += d; note(d)
      const lines = String(d).split(/\r?\n/).filter(Boolean)
      if (lines.length) lastLine = lines[lines.length - 1].slice(0, 300)
    })
    child.stderr.on('data', (d) => { stderr += d; note(d) })
    const kill = () => killTree(child.pid)
    const timer = setInterval(() => {
      const now = Date.now()
      if (now - started > capMs) { timedOut = true; clearInterval(timer); kill() }
      else if (now - last > stallMs) { stalled = true; clearInterval(timer); kill() }
    }, 15_000)
    const end = (r) => { clearInterval(timer); done({ stdout, stderr, timedOut, stalled, lastLine, minutes: Math.round((Date.now() - started) / 60000), ...r }) }
    child.on('error', (error) => end({ error, status: null }))
    child.on('close', (status) => end({ status }))
  })
}

async function run(role, a) {
  if (!a.cwd || !a.brief) bad(`${role} needs --cwd and --brief`)
  const cwd = resolve(a.cwd)
  if (!existsSync(cwd) || !statSync(cwd).isDirectory()) bad(`--cwd is not a directory: ${cwd}`)
  if (!existsSync(a.brief)) bad(`--brief not found: ${a.brief}`)
  if (role === 'verify' && !a.schema) bad('verify needs --schema')
  const timeout = Number(a.timeout ?? (role === 'review' ? 3600 : 5400))
  if (!Number.isFinite(timeout) || timeout <= 0) bad('--timeout must be a positive number of seconds')
  const stall = Number(a.stall ?? 20)
  if (!Number.isFinite(stall) || stall <= 0) bad('--stall must be a positive number of minutes')
  const activity = a.activity ?? process.env.AGY_ACTIVITY
  const model = a.model ?? DEFAULTS[role]
  if (a.schema && !existsSync(a.schema)) bad(`--schema not found: ${a.schema}`)
  const schema = a.schema ? resolve(a.schema) : SCHEMA[role]

  let snap
  try { snap = takeSnapshot(cwd, role !== 'verify') } catch (e) { bad(e.message) }

  // The brief can be long, so review and code read it from a fresh folder added to agy's
  // workspace instead of taking it on the command line. verify takes it in the prompt: an added
  // folder would become the folder agy runs commands in, instead of the repo. The snapshot is in
  // a different folder agy cannot reach.
  const inline = role === 'verify'
  const text = inline ? readFileSync(a.brief, 'utf8') : ''
  if (inline && text.length > 24000) bad(`the brief is ${text.length} characters; verify takes at most 24000`)
  const box = inline ? null : mkdtempSync(join(tmpdir(), 'agy-brief-'))
  const brief = box && join(box, 'brief.md')
  if (box) copyFileSync(a.brief, brief)
  const allowed = a.allow.length ? a.allow.map((c) => `\`${c}\``).join(', ') : '(none)'
  const rules = inline
    ? `Run commands in the current folder (${cwd.replace(/\\/g, '/')}), the repository under review. ` +
      `You may run only these shell commands, each exactly as written, plus read-only git commands (git status, git diff, git log, git show): ${allowed}. ` +
      `Any other command is denied and ends your turn with no answer. Do not create, edit, or delete any file yourself; ` +
      `files the allowed commands write as a side effect (test caches, build output) are fine. `
    : 'You have no shell in this run: never call run_command or any other command tool, not even to run a test, list files, or check a version; ' +
      'a command call is denied and ends your turn with no answer. Read and search with view_file, grep_search, find_by_name, and list_dir only. '
  const prompt = inline
    ? `${rules}Your final answer must be the JSON object the schema describes.\n\n${text}`
    : `Read the file "${brief.replace(/\\/g, '/')}" and follow it exactly. ${rules}Your final answer must be the JSON object the schema describes.`
  const mode = MODE[role] ? ['--mode', MODE[role]] : []
  const settings = role === 'verify'
    ? ['--settings', JSON.stringify({ agentMode: '', permissions: { allow: [...a.allow.map((c) => `command(${c})`), READONLY_GIT], deny: ['write_file(*)'] } })]
    // An explicit deny returns an error to the model and lets it go on; a command headless agy
    // cannot prompt for instead ends the turn with no answer (Claude models try commands more).
    : ['--settings', JSON.stringify({ permissions: { deny: ['command(*)'] } })]
  const args = ['-p', prompt, ...mode, ...settings, '--model', model, ...(box ? ['--add-dir', box] : []),
    '--output-format', 'stream-json', '--json-schema', schema, '--print-timeout', `${timeout}s`]
  if (a.conversation) args.push('--conversation', a.conversation)

  const r = await runAgy(args, cwd, (timeout + 60) * 1000, stall * 60_000, activity)
  if (box) try { rmSync(box, { recursive: true, force: true }) } catch {}

  const changed = changedSince(cwd, snap)
  let snapshot = null
  if (changed.length) {
    snapshot = snap.dir
    writeFileSync(join(snap.dir, 'state.json'), JSON.stringify(snap.state))
  } else {
    rmSync(snap.dir, { recursive: true, force: true })
  }

  const stderr = (r.stderr ?? '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
  const base = { model, changed, snapshot, stderr, denied: [] }
  const fallback = a['fallback-model'] === 'none' ? null : (a['fallback-model'] ?? FALLBACKS[role])
  const fail = (error, extra = {}) => {
    const res = { ok: false, ...base, error, quota: isQuota(`${error}\n${r.stderr}`), ...extra }
    // Out of quota and nothing touched: run the same call again once on the fallback model.
    if (res.quota && fallback && fallback !== model && changed.length === 0) {
      const argv = process.argv.slice(2).filter((x, i, all) => !['--model', '--fallback-model'].includes(x) && !['--model', '--fallback-model'].includes(all[i - 1]))
      const again = spawnSync(process.execPath, [fileURLToPath(import.meta.url), ...argv, '--model', fallback, '--fallback-model', 'none'],
        { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 64 * 1024 * 1024, windowsHide: true })
      let second
      try { second = JSON.parse(again.stdout) } catch { second = { ok: false, error: `the fallback run printed no JSON: ${String(again.stdout).slice(-500)}` } }
      print({ ...second, fallbackFrom: { model, error } }, again.status ?? 3)
    }
    print(res, 3)
  }
  if (r.stalled) fail(`agy showed no activity for ${stall} min and was stopped after ${r.minutes} min; its last event: ${r.lastLine}`, { stalled: true })
  if (r.timedOut) fail(`agy was still working at the hard limit of ${timeout + 60}s and was stopped; its last event: ${r.lastLine}`)
  if (r.error) fail(`agy could not run: ${r.error.message}`)
  // The stream's last result event carries what --output-format json would have printed.
  let out
  for (const line of r.stdout.split(/\r?\n/)) {
    try { const e = JSON.parse(line); if (e && e.event === 'result') out = e.result } catch {}
  }
  if (!out) fail(`agy exited ${r.status} without a result event: ${(r.stdout || r.stderr || '').slice(-2000)}`)
  base.denied = (out.denied_actions ?? []).map((d) => d.display_name ?? d.action)
  if (out.status !== 'SUCCESS' || !out.structured_output) {
    const why = base.denied.length ? `a command outside the allowed list was denied (${base.denied.join(', ')})` : (out.error ?? 'no structured output')
    fail(`agy status ${out.status}: ${why}`, { conversation_id: out.conversation_id, quota: isQuota(`${out.error ?? ''}\n${r.stderr}`) })
  }
  print({ ok: true, ...base, conversation_id: out.conversation_id, result: out.structured_output, usage: out.usage, duration_seconds: out.duration_seconds }, 0)
}

// realpath: node resolves import.meta.url through links, so a linked skills folder would not match.
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  let a
  try { a = parseArgs(process.argv.slice(2)) } catch (e) { bad(e.message) }
  const cmd = a._[0]
  if (!FLAGS[cmd]) bad('usage: agy-run.mjs check | review --cwd DIR --brief FILE | verify --cwd DIR --brief FILE --schema FILE [--allow CMD ...] | code --cwd DIR --brief FILE [--conversation ID] | restore --cwd DIR --snapshot DIR [--file PATH ...]')
  const unknown = Object.keys(a).filter((k) => k !== '_' && !((k === 'file' || k === 'allow') && a[k].length === 0) && !FLAGS[cmd].includes(k))
  if (unknown.length) bad(`unknown option for ${cmd}: --${unknown.join(', --')}`)
  if (a._.length > 1) bad(`unexpected argument: ${a._.slice(1).join(' ')}`)
  if (cmd === 'check') check(a)
  else if (cmd === 'restore') restore(a)
  else await run(cmd, a)
}
