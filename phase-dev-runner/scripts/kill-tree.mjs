// Ends a process and every process it started. Used by bg-run.mjs and agy-run.mjs.
// Killing only the parent would leave an AI CLI or a test server running on macOS and Linux.
import { spawnSync } from 'node:child_process'

export function killTree(pid) {
  const root = Number(pid)
  if (!Number.isInteger(root) || root <= 1) return
  if (process.platform === 'win32') { spawnSync('taskkill', ['/PID', String(root), '/T', '/F'], { windowsHide: true }); return }
  const kids = new Map()
  for (const line of (spawnSync('ps', ['-A', '-o', 'pid=,ppid='], { encoding: 'utf8' }).stdout ?? '').split('\n')) {
    const [p, parent] = line.trim().split(/\s+/).map(Number)
    if (p) kids.set(parent, [...(kids.get(parent) ?? []), p])
  }
  const all = [root]
  for (let i = 0; i < all.length; i++) all.push(...(kids.get(all[i]) ?? []))
  for (const p of all) try { process.kill(p, 'SIGKILL') } catch {}
}
