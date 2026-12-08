#!/usr/bin/env node
// Runs a long command in the background and answers "is it still working?" from what it does,
// not from a clock. Used for Codex, Antigravity, and test runs that outlast one Bash call.
//
//   node bg-run.mjs start  --dir DIR -- <command> [args...]
//   node bg-run.mjs status --dir DIR [--wait SEC] [--stall MIN] [--max MIN]
//   node bg-run.mjs stop   --dir DIR
//
// start returns at once. The command runs detached with its stdout in DIR/stdout and stderr in
// DIR/stderr; when it ends, its exit code is written to DIR/exit. It also gets CHECK_ACTIVITY and
// AGY_ACTIVITY set to DIR/activity.log, where codex-check.sh and agy-run.mjs stream what the AI
// is doing.
//
// status waits up to --wait seconds (default 540, inside one Bash call of 600000 ms) and
// returns early when the command ends or stops showing activity. Activity is any growth of
// DIR/activity.log, DIR/stdout, or DIR/stderr. It prints one JSON object:
//   { state, exit, minutes, idle_minutes, last }
//   state: finished (exit is set) | running (still showing activity: call status again)
//          | stalled (no activity for --stall minutes, default 20) | overtime (past --max, default 240)
//   last:  the newest line of activity, so a caller can say what it was doing.
// "running" is never a failure. Only stalled or overtime may end the wait, and then the caller
// runs stop before reporting.
//
// stop ends the command with every process it started and writes DIR/exit as "stopped".
// Exit codes: 0 answered; 2 bad arguments.

import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, openSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const argv = process.argv.slice(2)
const cmd = argv[0]
const dash = argv.indexOf('--')
const opts = dash >= 0 ? argv.slice(1, dash) : argv.slice(1)
const rest = dash >= 0 ? argv.slice(dash + 1) : []
const opt = (name, dflt) => { const i = opts.indexOf(`--${name}`); return i >= 0 ? opts[i + 1] : dflt }
const print = (obj, code = 0) => { process.stdout.write(`${JSON.stringify(obj)}\n`); process.exit(code) }
const bad = (msg) => print({ error: msg, usage: 'bg-run.mjs start --dir DIR -- CMD... | status --dir DIR [--wait SEC] [--stall MIN] [--max MIN] | stop --dir DIR' }, 2)

const dirArg = opt('dir')
if (!dirArg) bad('--dir is required')
const dir = resolve(dirArg)
const f = (name) => join(dir, name)
const read = (name) => { try { return readFileSync(f(name), 'utf8') } catch { return null } }
const mtime = (name) => { try { return statSync(f(name)).mtimeMs } catch { return 0 } }

if (cmd === 'start') {
  if (rest.length === 0) bad('start needs a command after --')
  if (existsSync(f('started'))) bad(`${dir} already holds a run; use a new --dir`)
  mkdirSync(dir, { recursive: true })
  writeFileSync(f('command.json'), JSON.stringify(rest))
  writeFileSync(f('started'), String(Date.now()))
  const sup = spawn(process.execPath, [fileURLToPath(import.meta.url), 'supervise', '--dir', dir], { detached: true, stdio: 'ignore', windowsHide: true })
  sup.unref()
  print({ started: true, dir })
}

if (cmd === 'supervise') {
  const command = JSON.parse(read('command.json'))
  const env = { ...process.env, CHECK_ACTIVITY: f('activity.log'), AGY_ACTIVITY: f('activity.log') }
  // On Windows a bare "bash" resolves to System32's WSL launcher before PATH; use Git Bash.
  if (process.platform === 'win32' && /^(bash|sh)(\.exe)?$/i.test(command[0])) command[0] = gitBash() ?? command[0]
  const child = spawn(command[0], command.slice(1), { stdio: ['ignore', openSync(f('stdout'), 'w'), openSync(f('stderr'), 'w')], env, windowsHide: true })
  writeFileSync(f('pid'), String(child.pid ?? ''))
  const finish = (code) => {
    if (existsSync(f('exit'))) process.exit(0)
    writeFileSync(f('exit.tmp'), existsSync(f('stopping')) ? 'stopped' : String(code)); renameSync(f('exit.tmp'), f('exit')); process.exit(0)
  }
  child.on('error', (e) => { writeFileSync(f('stderr'), `could not start: ${e.message}\n`, { flag: 'a' }); finish(127) })
  child.on('close', (code) => finish(code ?? 1))
}

function gitBash() {
  const dirs = [process.env.EXEPATH, ...(process.env.PATH ?? '').split(';')].filter(Boolean)
  for (const d of dirs) {
    if (/[\\/](system32|windowsapps)[\\/]?$/i.test(d)) continue
    const p = join(d, 'bash.exe')
    if (existsSync(p)) return p
  }
  return null
}

const lastLine = () => {
  const names = ['activity.log', 'stdout', 'stderr'].sort((a, b) => mtime(b) - mtime(a))
  for (const n of names) {
    const t = read(n)
    if (!t) continue
    const lines = t.split(/\r?\n/).filter((l) => l.trim())
    if (lines.length) return `${n}: ${lines[lines.length - 1].slice(0, 300)}`
  }
  return ''
}
const snapshot = () => {
  const started = Number(read('started') ?? Date.now())
  const lastAct = Math.max(started, mtime('activity.log'), mtime('stdout'), mtime('stderr'))
  const now = Date.now()
  const exit = read('exit')
  return { exit: exit === null ? null : exit.trim(), minutes: +((now - started) / 60000).toFixed(1), idle_minutes: +((now - lastAct) / 60000).toFixed(1) }
}

if (cmd === 'status') {
  if (!existsSync(f('started'))) bad(`no run in ${dir}`)
  const wait = Number(opt('wait', 540)) * 1000
  const stall = Number(opt('stall', 20))
  const max = Number(opt('max', 240))
  const until = Date.now() + wait
  for (;;) {
    const s = snapshot()
    if (s.exit !== null) print({ state: 'finished', ...s, last: lastLine() })
    if (s.idle_minutes >= stall) print({ state: 'stalled', ...s, last: lastLine() })
    if (s.minutes >= max) print({ state: 'overtime', ...s, last: lastLine() })
    if (Date.now() >= until) print({ state: 'running', ...s, last: lastLine() })
    spawnSync(process.execPath, ['-e', 'setTimeout(()=>{},5000)'])
  }
}

if (cmd === 'stop') {
  const pid = (read('pid') ?? '').trim()
  writeFileSync(f('stopping'), String(Date.now()))
  if (pid) {
    if (process.platform === 'win32') spawnSync('taskkill', ['/PID', pid, '/T', '/F'], { windowsHide: true })
    else try { process.kill(-Number(pid), 'SIGKILL') } catch { try { process.kill(Number(pid), 'SIGKILL') } catch {} }
  }
  if (!existsSync(f('exit'))) writeFileSync(f('exit'), 'stopped')
  print({ stopped: true, pid, ...snapshot() })
}

if (!['start', 'supervise', 'status', 'stop'].includes(cmd)) bad(`unknown command: ${cmd}`)
