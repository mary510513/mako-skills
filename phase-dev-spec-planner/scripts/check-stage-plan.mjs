// Checks a Stage Plan (references/output-template.md) before anyone runs it.
// Usage: node check-stage-plan.mjs <stage-plan.md> [--for-run] [--json]
//   --for-run  every stage not yet Complete must have a complete row (phased-automation-runner needs this)
//   --json     print { ok, errors, warnings, info, stages, codeWriter, reviewer, masterPlan, externalInterfaces } instead of text;
//              stages maps each id to { status, dependsOn, scope, consumes, produces }, which
//              phased-automation-runner uses to decide which stages can run at the same time
// Prints one line per problem, ERROR or WARN, and exits 1 if any ERROR was found.
import { existsSync, readFileSync } from 'node:fs'
import { dirname, isAbsolute, resolve } from 'node:path'

const [file, ...flags] = process.argv.slice(2)
if (!file) { console.error('usage: node check-stage-plan.mjs <stage-plan.md> [--for-run]'); process.exit(2) }
const forRun = flags.includes('--for-run')
const asJson = flags.includes('--json')
const stageInfo = {}
const text = readFileSync(file, 'utf8')
const problems = []
const error = (msg) => problems.push(`ERROR ${msg}`)
const warn = (msg) => problems.push(`WARN  ${msg}`)

// --- markdown helpers ---------------------------------------------------------------
const clean = (s) => s.replace(/`/g, '').trim()
// A pipe inside a cell is written \|, as in any Markdown table.
const cells = (line) => line.trim().replace(/^\||(?<!\\)\|$/g, '').split(/(?<!\\)\|/).map((c) => c.replace(/\\\|/g, '|').trim())
const isEmpty = (c) => c === '' || /^(-|—|tbd|todo|\?)$/i.test(c)
// Table under the first heading matching `heading`, as an array of { column: value }.
function table(heading) {
  const lines = text.split(/\r?\n/)
  const start = lines.findIndex((l) => /^#{2,3}\s/.test(l) && heading.test(l))
  if (start < 0) return null
  const rows = []
  let header = null
  for (let i = start + 1; i < lines.length && !/^#{1,3}\s/.test(lines[i]); i++) {
    const l = lines[i]
    if (!l.trim().startsWith('|')) continue
    if (/^\s*\|?\s*:?-{2,}/.test(l)) continue
    if (!header) { header = cells(l).map((h) => h.replace(/\(.*\)/, '').trim().toLowerCase()); continue }
    const c = cells(l)
    rows.push(Object.fromEntries(header.map((h, j) => [h, c[j] ?? ''])))
  }
  return { header: header ?? [], rows }
}
const list = (cell) => clean(cell).split(/;|<br\s*\/?>/i).map((s) => s.trim()).filter((s) => s && !isEmpty(s))
const ids = (cell) => clean(cell).split(/[,;\s]+/).map((s) => s.trim()).filter((s) => s && !isEmpty(s))

// --- Master plan: the master plan this plan is a sub-plan of (optional) --------------------
const mpLines = text.split(/\r?\n/).map((l) => l.replace(/[*_]/g, '').replace(/^\s*[-+]\s+/, '')).filter((l) => /^\s*master plan\s*:/i.test(l))
let masterPlan = null
if (mpLines.length > 1) error('more than one "Master plan:" line')
if (mpLines.length) {
  const p = clean(mpLines[0].replace(/^\s*master plan\s*:/i, '')).replace(/^\[.*?\]\((.*)\)$/, '$1')
  masterPlan = isAbsolute(p) ? p : [resolve(dirname(file), p), resolve(p)].find(existsSync) ?? resolve(dirname(file), p)
  if (!existsSync(masterPlan)) error(`Master plan file not found: ${p}`)
}

// --- Code writer: who writes the stages' code (optional; antigravity when absent) ----------
// "Code writer: claude" or "Code writer: antigravity[; review: <model id>][; code: <model id>]"
const codeWriter = { writer: 'antigravity', review: null, code: null }
const cwLines = text.split(/\r?\n/).map((l) => l.replace(/[*_]/g, '').replace(/^\s*[-+]\s+/, '')).filter((l) => /^\s*code writer\s*:/i.test(l))
if (cwLines.length > 1) error('more than one "Code writer:" line')
if (cwLines.length) {
  const parts = clean(cwLines[0].replace(/^\s*code writer\s*:/i, '')).split(';').map((s) => s.trim()).filter(Boolean)
  const who = (parts.shift() ?? '').toLowerCase()
  if (!['claude', 'antigravity'].includes(who)) error(`Code writer "${who}" is not claude or antigravity`)
  else codeWriter.writer = who
  for (const p of parts) {
    const m = p.match(/^(review|code)\s*:\s*(\S+)$/i)
    if (!m) error(`Code writer: "${p}" is not "review: <model id>" or "code: <model id>"`)
    else if (who !== 'antigravity') error('Code writer: models can only be named for antigravity')
    else codeWriter[m[1].toLowerCase()] = m[2]
  }
}

// --- Reviewer: who reviews and verifies the stages (optional; codex when absent) ----------
// "Reviewer: codex" keeps the order Codex, then Antigravity, then a Claude agent on another model.
// "Reviewer: claude" skips Codex and Antigravity (for example both out of quota): every review
// and verification goes straight to a Claude agent on a different model from the builder's.
const reviewer = { reviewer: 'codex' }
const rvLines = text.split(/\r?\n/).map((l) => l.replace(/[*_]/g, '').replace(/^\s*[-+]\s+/, '')).filter((l) => /^\s*reviewer\s*:/i.test(l))
if (rvLines.length > 1) error('more than one "Reviewer:" line')
if (rvLines.length) {
  const who = clean(rvLines[0].replace(/^\s*reviewer\s*:/i, '')).trim().toLowerCase()
  if (!['claude', 'codex'].includes(who)) error(`Reviewer "${who}" is not codex or claude`)
  else reviewer.reviewer = who
}

// --- Global Constraints and External Hard Gates --------------------------------------
const gcTable = table(/global constraints/i)
const gateTable = table(/external hard gates/i)
const gcIds = new Set((gcTable?.rows ?? []).map((r) => clean(r.id)).filter(Boolean))
const gateIds = new Set((gateTable?.rows ?? []).map((r) => clean(r.id)).filter(Boolean))
if (!gcTable) warn('no "Global Constraints" table')
if (!gateTable) warn('no "External Hard Gates" table')
for (const [name, t] of [['Global Constraints', gcTable], ['External Hard Gates', gateTable]]) {
  const seen = new Set()
  for (const r of t?.rows ?? []) {
    const id = clean(r.id)
    if (!id) error(`${name}: a row has no ID`)
    else if (seen.has(id)) error(`${name}: duplicate ID ${id}`)
    seen.add(id)
  }
}

// --- External Interfaces: existing interfaces the plan touches, decided while planning --
const extTable = table(/external interfaces/i)
const norm = (s) => clean(s).toLowerCase()
const extNames = new Set((extTable?.rows ?? []).map((r) => norm(r.interface ?? '')).filter(Boolean))
if (!extTable) warn('no "External Interfaces" table; add one, empty if the plan touches no existing interface')
for (const r of extTable?.rows ?? []) {
  const name = clean(r.interface ?? '')
  const change = norm(r['change in this plan'] ?? '')
  if (!name) { error('External Interfaces: a row has no interface name'); continue }
  if (!/^(none|compatible|breaking)\b/.test(change)) error(`External Interfaces: ${name} has change "${clean(r['change in this plan'] ?? '')}"; use none, compatible, or breaking: <how existing users keep working>`)
  if (change.startsWith('breaking')) {
    if (!/^breaking\s*:\s*\S/.test(change)) error(`External Interfaces: breaking change to ${name} does not say how existing users keep working`)
    if (isEmpty(clean(r.decision ?? ''))) error(`External Interfaces: breaking change to ${name} has no decision from the user yet`)
  }
}

// --- Stages ---------------------------------------------------------------------------
const stageTable = table(/^#{2,3}\s+stages\b/i)
if (!stageTable) { error('no "Stages" table'); finish() }
const REQUIRED = ['stage', 'status', 'goal', 'depends on', 'spec', 'allowed scope', 'exclusions', 'consumes', 'produces', 'acceptance ids', 'hard gates', 'validation commands']
for (const col of REQUIRED) if (!stageTable.header.includes(col)) error(`Stages table has no "${col}" column`)
const STATUSES = ['pending', 'ready', 'in progress', 'awaiting verification', 'complete', 'blocked', 'critical gap', 'failed']
const DETAIL = ['spec', 'allowed scope', 'exclusions', 'acceptance ids', 'validation commands']
const order = new Map()
const produced = new Map() // name -> stage id
const usedGc = new Set()
const specCache = new Map()

stageTable.rows.forEach((r, i) => {
  const id = clean(r.stage)
  const where = `stage ${id || `#${i + 1}`}`
  if (!id) { error(`row ${i + 1} of Stages has no stage id`); return }
  if (order.has(id)) error(`duplicate stage id ${id}`)
  order.set(id, i)
  const status = clean(r.status).toLowerCase()
  stageInfo[id] = {
    status,
    dependsOn: ids(r['depends on'] ?? '').filter((d) => d.toLowerCase() !== 'none'),
    scope: list(r['allowed scope'] ?? ''),
    consumes: list(r.consumes ?? '').filter((n) => n.toLowerCase() !== 'none'),
    produces: list(r.produces ?? '').filter((n) => n.toLowerCase() !== 'none'),
  }
  if (!STATUSES.includes(status)) error(`${where}: unknown status "${clean(r.status)}"`)
  for (const col of ['goal', 'depends on']) if (isEmpty(clean(r[col] ?? ''))) {
    if (col === 'depends on') { if (i > 0) warn(`${where}: "Depends On" is empty; write "none" if it has no dependency`) }
    else error(`${where}: no goal`)
  }
  for (const dep of ids(r['depends on'] ?? '').filter((d) => d.toLowerCase() !== 'none')) {
    if (!order.has(dep)) error(`${where}: depends on ${dep}, which is not an earlier stage`)
  }

  const detailed = DETAIL.every((c) => !isEmpty(clean(r[c] ?? '')))
  const partly = DETAIL.some((c) => !isEmpty(clean(r[c] ?? '')))
  if (!detailed && (partly || (forRun && status !== 'complete'))) {
    const missing = DETAIL.filter((c) => isEmpty(clean(r[c] ?? '')))
    ;(forRun && status !== 'complete' ? error : warn)(`${where}: row not complete, missing ${missing.join(', ')}`)
  }

  // Spec: "<path> § Stage <id>"
  let section = null
  const spec = clean(r.spec ?? '')
  if (!isEmpty(spec)) {
    const m = spec.match(/^(.+?)\s*§\s*Stage\s+(\S+)\s*$/i)
    if (!m) error(`${where}: Spec "${spec}" is not in the form "<path> § Stage <id>"`)
    else {
      const path = isAbsolute(m[1]) ? m[1] : [resolve(dirname(file), m[1]), resolve(m[1])].find(existsSync) ?? resolve(dirname(file), m[1])
      if (m[2] !== id) error(`${where}: Spec points at Stage ${m[2]}`)
      if (!existsSync(path)) error(`${where}: Spec file not found: ${m[1]}`)
      else {
        if (!specCache.has(path)) specCache.set(path, readFileSync(path, 'utf8'))
        const lines = specCache.get(path).split(/\r?\n/)
        const at = lines.findIndex((l) => new RegExp(`^###\\s+Stage\\s+${m[2].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(l))
        if (at < 0) error(`${where}: no "### Stage ${m[2]}" section in ${m[1]}`)
        else {
          const end = lines.findIndex((l, k) => k > at && /^#{1,3}\s/.test(l))
          section = lines.slice(at, end < 0 ? undefined : end).join('\n')
        }
      }
    }
  }

  // Acceptance IDs: a Global Constraint id, or an id defined in the stage's Phase Spec section.
  for (const acc of ids(r['acceptance ids'] ?? '')) {
    if (gcIds.has(acc)) { usedGc.add(acc); continue }
    if (section && !section.includes(acc)) error(`${where}: acceptance id ${acc} is not a Global Constraint and not found in its Phase Spec section`)
  }
  for (const gate of ids(r['hard gates'] ?? '').filter((g) => g.toLowerCase() !== 'none')) {
    if (!gateIds.has(gate)) error(`${where}: hard gate ${gate} is not in the External Hard Gates table`)
  }

  // Interfaces: everything consumed must be produced by an earlier stage, same spelling.
  for (const name of list(r.consumes ?? '').filter((n) => n.toLowerCase() !== 'none')) {
    if (/^external:/i.test(name)) {
      const ext = norm(name.replace(/^external:\s*/i, ''))
      if (extTable && !extNames.has(ext)) error(`${where}: consumes external interface "${ext}", which is not in the External Interfaces table`)
      continue
    }
    if (!produced.has(name)) warn(`${where}: consumes "${name}", which no earlier stage produces (mark it "external: ..." if it already exists)`)
  }
  for (const name of list(r.produces ?? '').filter((n) => n.toLowerCase() !== 'none')) {
    if (produced.has(name)) warn(`${where}: produces "${name}", already produced by stage ${produced.get(name)}`)
    else produced.set(name, id)
  }
})

// --- Parallel stages: open stages where neither depends on the other, directly or not ---
const deps = new Map(stageTable.rows.map((r) => [clean(r.stage), ids(r['depends on'] ?? '').filter((d) => d.toLowerCase() !== 'none')]))
const ancestors = (id, seen = new Set()) => {
  for (const d of deps.get(id) ?? []) if (!seen.has(d)) { seen.add(d); ancestors(d, seen) }
  return seen
}
// A path with * counts as the folder that holds the first part with *: src/user*.ts is src.
const scopeOf = (r) => list(r['allowed scope'] ?? '').map((p) => p.replace(/\\/g, '/').replace(/^\.\//, '').replace(/[^/]*\*.*$/, '').replace(/\/$/, '').toLowerCase())
const overlap = (a, b) => {
  const hits = []
  for (const x of a) for (const y of b) {
    if (x === '' || x === '.' || y === '' || y === '.') hits.push('the whole repo')
    else if (x === y || x.startsWith(`${y}/`) || y.startsWith(`${x}/`)) hits.push(x.length >= y.length ? x : y)
  }
  return [...new Set(hits)]
}
const open = stageTable.rows.filter((r) => clean(r.status).toLowerCase() !== 'complete' && clean(r.stage))
const notes = []
for (let i = 0; i < open.length; i++) for (let j = i + 1; j < open.length; j++) {
  const a = clean(open[i].stage), b = clean(open[j].stage)
  if (ancestors(a).has(b) || ancestors(b).has(a)) continue
  const shared = overlap(scopeOf(open[i]), scopeOf(open[j]))
  if (shared.length) warn(`stages ${a} and ${b} could run at the same time, but their Allowed Scope overlaps: ${shared.join(', ')}`)
  else notes.push(`${a} + ${b}`)
}
if (notes.length) problems.push(`INFO  can run at the same time (no shared dependency or scope): ${notes.join('; ')}`)

for (const gc of gcIds) if (!usedGc.has(gc)) warn(`Global Constraint ${gc} is not listed in any stage's Acceptance IDs`)
const last = stageTable.rows.at(-1)
if (last && !/integrat|regress/i.test(`${last.goal} ${last['allowed scope']}`)) warn(`the last stage (${clean(last.stage)}) does not look like the integration and regression stage`)
finish()

function finish() {
  const errors = problems.filter((p) => p.startsWith('ERROR')).length
  if (asJson) {
    const pick = (lvl) => problems.filter((p) => p.startsWith(lvl)).map((p) => p.slice(6))
    console.log(JSON.stringify({
      ok: errors === 0,
      errors: pick('ERROR'),
      warnings: pick('WARN '),
      info: pick('INFO '),
      stages: stageInfo,
      codeWriter,
      reviewer,
      masterPlan,
      externalInterfaces: (typeof extTable !== 'undefined' && extTable ? extTable.rows : []).map((r) => ({ name: clean(r.interface ?? ''), change: clean(r['change in this plan'] ?? ''), decision: clean(r.decision ?? '') })),
    }, null, 2))
    process.exit(errors ? 1 : 0)
  }
  for (const p of problems) console.log(p)
  const warnings = problems.filter((p) => p.startsWith('WARN')).length
  console.log(errors ? `${errors} error(s), ${warnings} warning(s)` : `OK, ${warnings} warning(s)`)
  process.exit(errors ? 1 : 0)
}
