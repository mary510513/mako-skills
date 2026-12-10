// Workflow script for phased-automation-runner. Run it with the Workflow tool's scriptPath and
// args { plan, repo, stages, awaiting, awaitingRulings, history, graph, maxParallel, worktreeRoot,
// antigravity, reviewer, fallbackModel, buildModel, lightModel, briefDir, progressFile, scan, scanAhead, specReviewAt,
// maxRejections, buildEffort, lightEffort, briefEffort, verifyEffort }.
//
// Every agent names its model, so none inherits the session's (possibly most expensive) one:
// buildModel builds, repairs, merges, rules, and reviews a spec after repeated rejections; lightModel only relays, marks, or runs git
// housekeeping; fallbackModel verifies when Codex and Antigravity cannot, and must differ from
// buildModel. Before a stage is built, an agent on fallbackModel writes a short stage brief to
// briefDir (outside the repo), so the builder reads the brief instead of whole design documents.
//
// Stages run in plan order, one at a time, each building on the commits of the one before it.
// When graph (the `stages` object of check-stage-plan.mjs --json) and worktreeRoot are given, up
// to maxParallel (default 2) ready stages whose Allowed Scope does not overlap are built at the
// same time, each in its own git worktree and branch. They are then merged into the plan's
// branch one at a time, in plan order, and each is verified on the merged result.
// Verification is Codex's. When Codex cannot run, Antigravity verifies instead (unless antigravity
// is false), running only the stage's validation commands; when it cannot either, a fresh Claude
// agent on fallbackModel, a different model from the one that built the stages. Each verdict says
// which verifier gave it.
// Without graph or worktreeRoot, or when no two ready stages are independent, the run is
// sequential exactly as before.
export const meta = {
  name: 'phased-plan-run',
  description: 'Run plan stages in dependency order, independent ones side by side, verifying each independently (Codex, else Antigravity, else another Claude model)',
  phases: [{ title: 'Stages' }],
}

const RUNNER = '~/.claude/skills/phase-dev-runner/SKILL.md'
const CODEX_CHECK = '~/.claude/skills/phase-dev-runner/scripts/codex-check.sh'
const BRIEF_FRESH = '~/.claude/skills/phased-automation-runner/scripts/brief-fresh.mjs'
const CODEX_SCHEMA ='~/.claude/skills/phased-automation-runner/codex-verdict.schema.json'
const AGY_RUN = '~/.claude/skills/phase-dev-runner/scripts/agy-run.mjs'
const BG_RUN = '~/.claude/skills/phase-dev-runner/scripts/bg-run.mjs'
// A workflow agent that ends its turn to wait for a background notice is made to return at once,
// so its run closes as failed with the work uncommitted.
const LONG_RUN =
  `A command that may take over 5 minutes (a full test or e2e suite): start it with \`node ${BG_RUN} start --dir <a new folder outside the repo> -- <command>\`, then call \`node ${BG_RUN} status --dir <that folder>\` (Bash timeout 600000) again and again while it answers "running". ` +
  `Never wait with run_in_background or Monitor, and never end your turn to wait for a notice: no notice comes, and you are made to return your result at once, unfinished. `
const CHECKS = {
  type: 'object',
  properties: {
    ok: { type: 'boolean' },
    commands: {
      type: 'array',
      items: {
        type: 'object',
        properties: { command: { type: 'string' }, exit: { type: 'string' }, log: { type: 'string' }, tail: { type: 'string' } },
        required: ['command', 'exit', 'log', 'tail'],
      },
    },
    summary: { type: 'string' },
  },
  required: ['ok', 'commands', 'summary'],
}
const RESULT = {
  type: 'object',
  properties: {
    terminal: { type: 'string', enum: ['completed', 'blocked', 'critical_gap', 'failed', 'skipped'] },
    commit: { type: 'string' },
    contracts: { type: 'array', items: { type: 'string' } },
    interfaces: { type: 'array', items: { type: 'string' } },
    summary: { type: 'string' },
  },
  required: ['terminal', 'contracts', 'summary'],
}
const VERDICT = {
  type: 'object',
  properties: {
    verifier_ok: { type: 'boolean' },
    failure: { type: 'string', enum: ['none', 'unavailable', 'worktree_changed', 'bad_args'] },
    passed: { type: 'boolean' },
    contracts: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          result: { type: 'string', enum: ['pass', 'fail', 'not_run', 'not_applicable'] },
          evidence: { type: 'string' },
        },
        required: ['id', 'result', 'evidence'],
      },
    },
    problems: { type: 'array', items: { type: 'string' } },
    followups: { type: 'array', items: { type: 'string' } },
  },
  required: ['verifier_ok', 'failure', 'passed', 'contracts', 'problems'],
}
const REVIEW = {
  type: 'object',
  properties: {
    outcome: { type: 'string', enum: ['spec_wrong', 'requirement', 'verifier_overreach', 'implementation'] },
    detail: { type: 'string' },
    amendments: { type: 'array', items: { type: 'string' } },
    problems: { type: 'array', items: { type: 'string' } },
    followups: { type: 'array', items: { type: 'string' } },
    approach: { type: 'string' },
  },
  required: ['outcome', 'detail', 'amendments', 'problems', 'followups', 'approach'],
}
const MARKED = {
  type: 'object',
  properties: { ok: { type: 'boolean' }, commit: { type: 'string' }, summary: { type: 'string' } },
  required: ['ok', 'summary'],
}
const WORKTREES = {
  type: 'object',
  properties: {
    ok: { type: 'boolean' },
    reason: { type: 'string' },
    worktrees: {
      type: 'array',
      items: {
        type: 'object',
        properties: { stage: { type: 'string' }, path: { type: 'string' }, branch: { type: 'string' } },
        required: ['stage', 'path', 'branch'],
      },
    },
  },
  required: ['ok', 'worktrees'],
}
const RULING = {
  type: 'object',
  properties: {
    stage: { type: 'string' },
    kind: { type: 'string', enum: ['merge_conflict', 'interface', 'acceptance'] },
    decision: { type: 'string' },
    cites: { type: 'string' },
  },
  required: ['stage', 'kind', 'decision', 'cites'],
}
const MERGED = {
  type: 'object',
  properties: {
    status: {
      type: 'string',
      enum: ['merged', 'needs_interface', 'needs_acceptance', 'requirement_conflict', 'external_interface', 'merge_denied', 'failed'],
    },
    commit: { type: 'string' },
    detail: { type: 'string' },
    rulings: { type: 'array', items: RULING },
  },
  required: ['status', 'detail', 'rulings'],
}
const CHECKED = {
  type: 'object',
  properties: { ok: { type: 'boolean' }, problems: { type: 'array', items: { type: 'string' } } },
  required: ['ok', 'problems'],
}

const awaiting = args.awaiting ?? {}
const graph = args.graph ?? null
const root = String(args.worktreeRoot ?? '').replace(/[\\/]+$/, '')
const LEDGER = `${args.plan.replace(/\.md$/i, '')}-rulings.md`
let width = graph && root ? Math.max(1, args.maxParallel ?? 2) : 1
const FALLBACK_MODEL = args.fallbackModel ?? 'sonnet'
const BUILD_MODEL = args.buildModel ?? 'opus'
const LIGHT_MODEL = args.lightModel ?? 'haiku'
// Reasoning effort per kind of agent. An agent's thinking stays in its context and is read again
// on every later call, so a long build pays for high effort many times over. Builders and
// verifiers judge; relays, checks, marks, and git housekeeping only run commands.
const BUILD_EFFORT = args.buildEffort ?? 'medium'
const LIGHT_EFFORT = args.lightEffort ?? 'low'
const BRIEF_EFFORT = args.briefEffort ?? 'medium'
const VERIFY_EFFORT = args.verifyEffort ?? 'high'
if (FALLBACK_MODEL === BUILD_MODEL) throw new Error(`fallbackModel (${FALLBACK_MODEL}) must differ from buildModel (${BUILD_MODEL})`)
const BRIEF_DIR = String(args.briefDir ?? `${String(args.repo).replace(/[\\/]+$/, '')}.briefs`).replace(/[\\/]+$/, '')
const PROGRESS = String(args.progressFile ?? `${BRIEF_DIR}/progress.log`)
// scan: true (default) writes the briefs of the next scanAhead (3) stages first and stops before
// building anything if any brief reports a spec gap; later stages get theirs just before they are
// built, since the documents change in between and a brief is costly to write twice; 'only' does just that and returns; false skips it.
const SCAN = args.scan ?? true
const SCAN_AHEAD = Math.max(1, args.scanAhead ?? 3)
// reviewer 'claude' (the Stage Plan's "Reviewer: claude", for example when Codex and Antigravity
// are both out of quota): neither is tried, and the Claude agent on fallbackModel verifies.
const CLAUDE_ONLY = args.reviewer === 'claude'
const VERIFIERS = CLAUDE_ONLY ? ['claude'] : ['codex', ...(args.antigravity === false ? [] : ['antigravity']), 'claude']

// ---- Verification, repair, and marking: the same for every stage --------------------------

// A test that fails and then passes on the same code says nothing about the stage by itself.
const UNSTABLE =
  `A test that failed in one run and passed in another at the same commit is unstable, also when its failure was a test worker that crashed or timed out while starting. Read its failure: if it shows a defect in the product code, such as a race a user can hit, that defect is a problem. ` +
  `Otherwise it is a followup naming the test and the failure, neither a problem nor a reason to fail a contract. A test that fails in both runs, or that passed in no run, is not unstable. `

// Without a limit on the conditions, a verifier can always find one more edge case.
const CONDITIONS =
  `Judge the product under the conditions it is meant for: those the documents describe, and what ordinary use brings, such as a slow or lost response, a reload, a double click, or the next person arriving at once. ` +
  `A defect that appears only under a condition no document mentions and ordinary use does not bring (a setting far beyond any sensible value, a volume far beyond the planned scale, a second tab on a device meant to show one screen) is a followup that names the condition, neither a problem nor a reason to fail a contract. ` +
  `It is still a problem when it permanently loses or falsifies data, records an action under the wrong person, or opens a security or permission hole; for security, assume a hostile user. `

// What every verifier is asked to do, whoever it is.
const verifyTask = (stage, commit, rulings, checks, ctx) =>
  `Independently verify stage ${stage} of the plan ${args.plan}${commit ? `, built up to commit ${commit}` : ''}. Another agent built it; do not trust its run record. ` +
  `Read the project's instruction files (AGENTS.md, CLAUDE.md) and the stage contract. ` +
  `This verification is also the stage's only code review (the builder ran no diff review of its own): inspect the stage's changes (\`git log\` and \`git diff\` from the commit before the stage's first commit${commit ? ` to ${commit}` : ''}) against the stage contract, ` +
  `and sort what you find into problems, which reject the stage, and followups, which do not. ` +
  `A problem is one of these, and quotes the text it breaks or gives the steps that reproduce it: ` +
  `(a) an acceptance contract of the stage that is not met, or that its tests check only weakly; a document a contract cites counts only for the sections and the subject the contract names; ` +
  `(b) work the stage's own task list names that is missing; ` +
  `(c) a functional defect in the stage's changes: lost or wrong data, a false result shown to the user, an operation the user cannot complete, a security or permission hole; ` +
  `(d) a regression, a change outside the stage's Allowed Scope, or a broken project instruction (an instruction that only points to a document, such as "the spec is the authority" or "for UI read X", does not make that document a contract of this stage). ` +
  `Everything else goes in followups, one line each with its source: in particular a clause of a general guideline (style, layout, interaction, accessibility) that no contract of the stage cites. A general line such as "styles follow document X" does not make all of X a contract. Do not report a test you would merely have written differently at all. ` +
  CONDITIONS +
  `A value the spec marks as the user's to decide must not be invented by the stage: that is a problem. A style or technical value the spec merely leaves open is the builder's to choose and record in the run record. ` +
  (checks && checks.ok
    ? `The workflow itself (not the agent that built the stage) has just run the stage's validation commands and the project's full test command in this repo at this commit, one at a time. Their results: ${JSON.stringify(checks.commands)}. ` +
      `Each log holds the command's full output: start from these logs, reading the ones you need. ` +
      `Whenever a contract needs evidence the logs do not give, or a log looks doubtful (a skipped test, a cached result, output that does not match the code), run the part of the validation that settles it yourself: ` +
      `a test package or a single test, one gate or check script, one e2e spec, as many as you need, one at a time, in this repo. ` +
      `Do not rerun the whole suite only to repeat what a log already shows, and do not copy the repo elsewhere. ` +
      `A failure the run record lists in its baseline (present before the stage) is not this stage's problem; any other failure in these logs is, unless the test is unstable. ` +
      `A command listed twice failed and was run once more, unchanged. ` + UNSTABLE
    : `Re-run the validation yourself, using the project's own toolchain (for example \`uv run\`, not bare \`python\`) through its entry scripts or after loading the environment they load. ` +
      `Run heavy commands (full test suite, full check script, builds) one at a time, never two at once: a lock conflict or timeout from overlapping runs is not a stage failure; rerun it alone. ` +
      `Run the project's full test command too. A failure the run record lists in its baseline (present before the stage) is not this stage's problem; any other failure is, unless the test is unstable: run a command that failed once more before you judge it. ` + UNSTABLE) +
  `A "command not found" or exit 49 from the Windows Store python alias means you used the wrong invocation: fix it and rerun; it is not a test result. ` +
  `A command that fails only because of your sandbox (access denied to a named pipe, a path, or a process it starts, as pwsh or node can hit) is not a test result and not missing evidence: ask for approval to run it outside the sandbox and run it again. ` +
  `Do not modify, create, or delete any file in the repo, and do not commit. ` +
  (ctx.ids && ctx.ids.length ? `The stage's acceptance contracts are exactly these ids: ${JSON.stringify(ctx.ids)}. Add none of your own. ` : '') +
  `Judge every acceptance contract of the stage, each exactly once, against real evidence: pass only if the evidence proves it; not_run if you could not get evidence; fail if it contradicts; not_applicable only with the reason as evidence. ` +
  `When a contract has several clauses (a condition, a source it must come from, a limit), give evidence for each clause; a gate or test passing proves only what that gate or test checks, so read what it checks before citing it. A clause of a contract that the run record moves to an observation or a follow-up is not met: judge the contract fail, unless a review ruling below excludes it. ` +
  `The stage's status is expected to read \`Awaiting Verification\` (in the plan's own spelling): it moves to Complete only after this verification, so that status is not a problem. ` +
  `Report as a problem: no stage commit, a run record that is missing or does not state what was done and how it was validated, a full-suite failure that is neither in the baseline nor unstable, or a dirty worktree. ` +
  (rulings && rulings.length
    ? `This stage was built beside other stages and merged into the plan's branch with these rulings: ${JSON.stringify(rulings)}. ` +
      `Check each against the requirement text it cites, and report as a problem any ruling the requirement does not support. `
    : '') +
  (ctx.excluded && ctx.excluded.length
    ? `An independent review ruled that these do not block this stage and recorded them as follow-ups; do not report them again: ${JSON.stringify(ctx.excluded)}. `
    : '') +
  (ctx.open && ctx.open.length
    ? `An earlier verification of this stage reported these problems, and no repair since may have fixed them: ${JSON.stringify(ctx.open)}. Check each one again and report each that is still present. `
    : '') +
  `Each problem you report costs a repair and another verification, so report them all in this one pass: when you find a defect against a rule (a requirement, an interaction rule, a validation rule), check that rule in every place the stage's changes apply it (every form, handler, endpoint, or state change) and list each instance you find, before you return. Do not stop at the first problem. ` +
  `When a contract names a section of a rule document, go through that section clause by clause for each surface the stage adds or changes before you return; do this for no other section. ` +
  `Set passed to true if every applicable contract is pass and problems is empty; followups never make it false. Put nothing in problems that is not a problem (no notes on what you reviewed).`

// How a relay waits for Codex or Antigravity: by asking the run what it is doing, never by a clock.
const waitRule = (what) =>
  `   Never run that command directly, not even once to try it: run only \`node ${BG_RUN} start --dir <a new folder from mktemp -d> -- <that command>\`; it returns at once. Then run \`node ${BG_RUN} status --dir <that folder>\` (Bash timeout 600000) again and again while it answers state "running"; each call waits up to 9 minutes and shows what ${what} is doing now. ` +
  `"running" means it is still working: never treat it as a failure, however long it takes. Wait only this way: no sleep, Monitor, ps, pgrep, or run_in_background. ` +
  `If it answers "stalled" or "overtime", run \`node ${BG_RUN} stop --dir <that folder>\` and return failure "unavailable" with its \`last\` line as the problem. When it answers "finished", \`exit\` is the exit code and the output is in <that folder>/stdout.\n`

const failureRule =
  `   For every failure also return verifier_ok false, passed false, contracts [], and the script output as the only problem.\n` +
  `Never edit, stage, revert, or commit anything.\n\n`

const viaCodex = (stage, commit, rulings, checks, ctx) => agent(
  `You relay an independent Codex verification of stage ${stage} of ${args.plan} in repo ${args.repo}. You do not judge the stage yourself.\n` +
  `1. Write the prompt below to a new file from mktemp (outside the repo).\n` +
  `2. Run: bash ${CODEX_CHECK} auto "${args.repo}" ${CODEX_SCHEMA} <that file>, in the background as below.\n` + waitRule('Codex') +
  `3. Act on the exit code:\n` +
  `   - 0: return Codex's JSON exactly, with verifier_ok true and failure "none". Do not change any field.\n` +
  `   - 3 (Codex unavailable, failed, or gave no output): if the output says a usage limit or quota was hit, do not retry: return failure "unavailable" with a problem that starts with "quota:" and quotes Codex's message. Otherwise retry once; if it fails again, return failure "unavailable".\n` +
  `   - 4 (Codex changed the worktree): do not retry, and do not revert or clean anything. Return failure "worktree_changed".\n` +
  `   - 2 or any other code: do not retry. Return failure "bad_args".\n` +
  failureRule +
  `PROMPT FOR CODEX:\n` + verifyTask(stage, commit, rulings, checks, ctx),
  { label: `verify:${stage}`, phase: 'Stages', schema: VERDICT, model: LIGHT_MODEL, effort: LIGHT_EFFORT },
)

// Antigravity runs only the commands it is allowed: the stage's validation commands, the full
// test command, and read-only git. It may not write files.
const viaAntigravity = (stage, commit, rulings, checks, ctx) => agent(
  `Codex cannot run, so Antigravity verifies stage ${stage} of ${args.plan} in repo ${args.repo} instead. You relay its verdict; you do not judge the stage or run its tests yourself.\n` +
  `1. Find the commands it may run, exactly as the project writes them: the stage's Validation Commands (its Stage Plan row) and the project's full test command (its instruction files, AGENTS.md or CLAUDE.md). Run none of them.\n` +
  `2. Write the task below to a new file from mktemp (outside the repo).\n` +
  `3. Run: node ${AGY_RUN} verify --cwd "${args.repo}" --brief <that file> --schema ${CODEX_SCHEMA} --allow "<command>" (one --allow per command), in the background as below.\n` + waitRule('Antigravity') +
  `4. Act on the result:\n` +
  `   - exit 0 and \`changed\` empty: return its \`result\` exactly, with verifier_ok true and failure "none". Do not change any field.\n` +
  `   - \`changed\` not empty (Antigravity changed files): do not retry, revert, or run restore. Return failure "worktree_changed" with the changed files and the snapshot path.\n` +
  `   - exit 3 with \`denied\` not empty (it tried a command outside the list): do not retry. Return failure "unavailable" naming the denied commands.\n` +
  `   - exit 3 with \`quota\` true: do not retry. Return failure "unavailable" with a problem that starts with "quota:" and quotes its error.\n` +
  `   - exit 3 otherwise: retry once. If it fails again, return failure "unavailable".\n` +
  `   - exit 2 or any other code: do not retry. Return failure "bad_args".\n` +
  failureRule +
  `TASK FOR ANTIGRAVITY:\n` + verifyTask(stage, commit, rulings, checks, ctx),
  { label: `verify-agy:${stage}`, phase: 'Stages', schema: VERDICT, model: LIGHT_MODEL, effort: LIGHT_EFFORT },
)

const viaClaude = (stage, commit, rulings, checks, ctx) => agent(
  `${CLAUDE_ONLY ? 'The plan names Claude as its reviewer' : 'Codex and Antigravity cannot run'}, so you verify stage ${stage} of ${args.plan} in repo ${args.repo} yourself, as an independent verifier on a different model from the one that built it.\n` +
  `First record \`git rev-parse HEAD\` and \`git status --porcelain=v1 -uall\`. When you are done, record them again: if either differs, return verifier_ok false, failure "worktree_changed", passed false, contracts [], and both listings as the problem, and revert nothing. ` +
  `Otherwise return verifier_ok true and failure "none". ` + LONG_RUN + `\n\n` + verifyTask(stage, commit, rulings, checks, ctx),
  { label: `verify-claude:${stage}`, phase: 'Stages', schema: VERDICT, model: FALLBACK_MODEL, effort: VERIFY_EFFORT },
)

const VIA = { codex: viaCodex, antigravity: viaAntigravity, claude: viaClaude }
const NAME = { codex: 'Codex', antigravity: 'Antigravity', claude: `Claude (${FALLBACK_MODEL})` }

const runChecks = (stage, commit) => agent(
  `In repo ${args.repo}, run the validation of stage ${stage} of ${args.plan}${commit ? ` at commit ${commit}` : ''} so independent verifiers can read the results instead of each running them. You judge nothing.\n` +
  `1. Find the commands, exactly as the project writes them: the stage's Validation Commands (its Stage Plan row) and the project's full test command (its instruction files, AGENTS.md or CLAUDE.md). Use the project's entry scripts or load the environment they load.\n` +
  `2. Run them one at a time, never two at once. For each, start it with \`node ${BG_RUN} start --dir ${BRIEF_DIR}/checks/${stage}-<n> -- <shell> -c "cd <repo> && <command>"\` (a new n each time; the shell the project's scripts need, bash or pwsh), ` +
  `then run \`node ${BG_RUN} status --dir <that folder> --stall 30\` (Bash timeout 600000) again and again while it answers "running". Wait only this way: no sleep, Monitor, ps, pgrep, or run_in_background. ` +
  `If it answers "stalled" or "overtime", run \`node ${BG_RUN} stop --dir <that folder>\` and record exit "stalled". ` +
  `When a command exits nonzero, run that same command once more, whole, in a new folder, and return both runs as two entries, the first run first. Never a third time.\n` +
  `3. For each command return the command, its exit, the log path (<that folder>/stdout), and the last 15 lines of its output as tail. Do not read whole logs. Change no file in the repo and commit nothing.\n` +
  `Return ok true when every command ran to an exit code (pass or fail), or ok false and why if you could not run them.`,
  { label: `checks:${stage}`, phase: 'Stages', schema: CHECKS, model: LIGHT_MODEL, effort: LIGHT_EFFORT },
)

// A verifier out of quota stays skipped for the rest of this run: retrying it each stage only
// costs a relay agent and the same answer.
const outOfQuota = new Set()
// Try each verifier in turn while the one before it is unavailable. Any other failure (it
// changed the worktree, or was invoked wrongly) stops at that verifier.
const verify = async (stage, commit, rulings, ctx) => {
  const skipped = []
  log(`${stage}: running the validation commands for the verifiers`)
  const checks = await runChecks(stage, commit)
  for (const who of VERIFIERS) {
    if (outOfQuota.has(who) && who !== 'claude') { skipped.push(`${NAME[who]}: out of quota earlier in this run`); continue }
    const v = await VIA[who](stage, commit, rulings, checks, ctx)
    if (v && (v.verifier_ok || v.failure !== 'unavailable')) return { ...v, verifier: NAME[who], ...(skipped.length ? { fallbackFrom: skipped } : {}), ...(checks?.ok ? { checks: checks.commands } : {}) }
    if (v && v.problems.some((p) => /^quota:/i.test(p))) { outOfQuota.add(who); log(`${NAME[who]} is out of quota; skipping it for the rest of this run`) }
    skipped.push(`${NAME[who]}: ${v ? v.problems.join('; ') : 'the relay returned no result'}`)
    log(`${stage}: ${NAME[who]} could not verify${who === 'claude' ? '' : ', trying the next verifier'}`)
  }
  return { verifier_ok: false, failure: 'unavailable', passed: false, contracts: [], problems: skipped, verifier: 'none', fallbackFrom: skipped }
}

// Everything that keeps a verdict from passing. The verdict must judge each contract the stage
// committed to exactly once, every judged contract must pass (or be not_applicable) with evidence,
// and the verifier must report no problem.
const gaps = (v, expected) => {
  if (!v) return ['the verifier returned no result']
  const out = [...v.problems]
  if (expected.length === 0) out.push('the stage reported no acceptance contract ids')
  const ids = v.contracts.map((c) => c.id)
  for (const id of new Set([...expected, ...ids])) {
    const n = ids.filter((x) => x === id).length
    if (n === 0) out.push(`contract ${id} was not judged`)
    if (n > 1) out.push(`contract ${id} was judged ${n} times`)
  }
  for (const c of v.contracts) {
    if (c.result !== 'pass' && c.result !== 'not_applicable') out.push(`contract ${c.id} is ${c.result}: ${c.evidence}`)
    else if (!c.evidence.trim()) out.push(`contract ${c.id} is ${c.result} with no evidence`)
  }
  if (!v.passed && out.length === 0) out.push('the verifier set passed to false without naming a problem')
  return out
}
const accepted = (v, expected) => Boolean(v) && v.verifier_ok && v.passed && gaps(v, expected).length === 0

const BASELINE = `${BRIEF_DIR}/baseline.json`
const markComplete = (stage, commit, verifier, checks, followups) => agent(
  `In repo ${args.repo}, stage ${stage} of ${args.plan} passed independent verification by ${verifier}${commit ? ` at commit ${commit}` : ''}. ` +
  (checks
    ? `First, so the next stage need not rerun the full test suite for its baseline, write ${BASELINE} (outside the repo; delete an old one with \`rm\` first, without reading it) with one Write call holding exactly this JSON, where <commit> is ${commit ? commit : 'the output of `git rev-parse HEAD` before you commit anything'}: ` +
      JSON.stringify({ stage, commit: '<commit>', commands: checks.filter((c, i) => !checks.slice(i + 1).some(later => later.command === c.command)).map(({ command, exit, log }) => ({ command, exit, log })) }) + '. Then: '
    : `First delete ${BASELINE} if it exists (\`rm -f\`). Then: `) +
  `Change that stage's status in the plan from \`Awaiting Verification\` to \`Complete\`, spelled exactly as the plan itself defines its statuses (for example lowercase), everywhere the plan states this stage's status (its Stage Plan cell and any status line in its stage record); one edit per place, not a rewrite of the file. If the stage's run record exists, append one line to it saying it was independently verified by ${verifier}${commit ? ` at ${commit}` : ''}. ` +
  (followups.length
    ? `Also append these follow-ups, each as one line starting with the stage id, to the plan's Follow-ups section (create it at the end of the plan, titled in the plan's language, if there is none; write one line for several that say the same thing, and skip one already listed): ${JSON.stringify(followups)}. `
    : '') +
  `Change nothing else. Stage only those files and commit them, following the project's commit message convention, or \`chore(stage): verify ${stage}\` if it has none, and name the verifier (${verifier}) in the message's subject. ` +
  `Return ok true and the new commit hash, or ok false and the reason.`,
  { label: `mark:${stage}`, phase: 'Stages', schema: MARKED, model: LIGHT_MODEL, effort: LIGHT_EFFORT },
)

// ---- Stage briefs: read the design documents once, on a cheaper model ----------------------

const GAP = {
  type: 'object',
  properties: {
    kind: { type: 'string', enum: ['contradiction', 'missing_decision', 'untestable', 'missing_prerequisite'] },
    // Who resolves it: requirements (the requirement documents are silent or contradict; the
    // user decides), plan_mismatch (the plan disagrees with clear requirements), plan_order (the
    // plan's stage order or scope leaves something unbuilt), technical (no source decides a
    // technical detail).
    owner: { type: 'string', enum: ['requirements', 'plan_mismatch', 'plan_order', 'technical'] },
    detail: { type: 'string' },
    cites: { type: 'string' },
  },
  required: ['kind', 'owner', 'detail', 'cites'],
}
const BRIEF = {
  type: 'object',
  properties: {
    ok: { type: 'boolean' },
    path: { type: 'string' },
    summary: { type: 'string' },
    gaps: { type: 'array', items: GAP },
  },
  required: ['ok', 'summary', 'gaps'],
}
const CONTRACT_IDS = `exactly the ids in the stage's Acceptance IDs (its Stage Plan row), or the ids of its acceptance criteria when the plan has no such column; not the rule-checklist rows under them`
const briefPath = (stage) => `${BRIEF_DIR}/${safe(stage)}.md`
const briefNote = (stage) =>
  `The user started this run through phased-automation-runner, which is the user's start of phase-dev-runner: follow it. ` +
  `Your progress file is ${PROGRESS} (see the runner's Progress Line section). ` +
  `An independent verification runs after you, with its own run of the validation commands and the full test command, and it also reviews your diff: skip Codex Gate B (see the runner's Coordinator Runs section). ` +
  `Baseline: ${BASELINE}, if it exists, holds the full test command's results from the last stage's verification (its commit, and each command's exit and log path); use it as the runner's Coordinator Runs section says. ` +
  `Its stage brief is ${briefPath(stage)}: read it first and use it in place of reading whole design documents. ` +
  `The plan, the stage's Phase Spec section, and the documents they cite stay the authority: when the brief is missing, unclear, or seems to disagree with them, read the source lines it points to (never a whole document of more than 300 lines). `
const briefed = new Set()
const brief = async (stage, repoDir) => {
  if (briefed.has(stage)) return { ok: true, path: briefPath(stage), summary: 'written by the gap scan', gaps: [] }
  const b = await briefAgent(stage, repoDir)
  if (b?.ok) briefed.add(stage)
  return b
}
const briefAgent = (stage, repoDir) => agent(
  `Write a stage brief for stage ${stage} of ${args.plan} in repo ${repoDir}, for the agent that will build it. You change nothing in the repo.\n` +
  `If ${briefPath(stage)} already exists, run \`node ${BRIEF_FRESH} --repo "${repoDir}" --brief "${briefPath(stage)}"\`. On exit 0 it is current: read only its Gaps section, return ok true with its path and those gaps, and change nothing. On exit 1 delete it at once with \`rm\` (do not read it: the Write tool refuses to overwrite a file it has not read, and you are replacing it whole), then write it anew.\n` +
  `Read the project's instruction files (AGENTS.md, CLAUDE.md), the plan's Stage Plan row for ${stage}, its Phase Spec section, and only the parts of other documents that the row or section cites. ` +
  `To find a part, list headings with grep -n and read just that range; do not read a whole document of more than 300 lines. Read each part once.\n` +
  `Compose the whole brief first, then create the folder and write ${briefPath(stage)} with a single Write call, at most 20,000 characters. After that Write, do nothing more with the file: do not read it back, run brief-fresh.mjs on it, count its characters, or write it again; a second Write or any Edit of it is a failure of this task. ` +
  `Its first line is \`<!-- brief {"stage":"${stage}","commit":"<git rev-parse HEAD>","reads":[{"path":"<repo-relative path>","lines":[[<first>,<last>]]}]} -->\` (JSON on one line): every file you quoted or relied on, with the line ranges you read as numbered at that commit, taken from the line numbers your Read or grep -n output showed, each widened by 3 lines on both sides; leave out lines only for a file you read whole. ` +
  `For the plan, list only stage ${stage}'s own row, the rows of the global criteria it lists, and its own Phase Spec section, so other stages' status changes do not make this brief stale. ` +
  `Write the brief, its gaps, and the summary you return in the language of the plan document (quotes stay as they are). Then these sections:\n` +
  `1. Stage row: the Stage Plan row as it is (Allowed Scope, Depends On, Consumes, Produces, Validation Commands).\n` +
  `2. Acceptance criteria: every one, quoted word for word with its id, and the plan's global criteria that apply to this stage.\n` +
  `3. Cited requirements: each requirement the section cites, quoted word for word, with file:line.\n` +
  `4. Project rules that apply to this stage: the full test command, toolchain invocations, commit message convention, and the gates the instruction files require, each with file:line; and every section of a rule document (UI and interaction guidelines, error-handling, API, accessibility conventions) that an acceptance or global criterion of the stage names, as a list of its clauses with file:line, one line each, so the builder can check each clause.\n` +
  `5. Where to read more: for each other relevant topic, the file and line range, one line each. No summaries of anything you did not quote.\n` +
  `6. Gaps: each problem in the requirements themselves that a builder cannot settle alone and that would mean rework if settled wrongly, judged from the documents only (the code may not exist yet): ` +
  `two cited sources that contradict each other (contradiction); a decision the stage needs that no source makes (missing_decision); an acceptance criterion no evidence could prove (untestable); ` +
  `or something the stage needs that no earlier stage or existing source provides (missing_prerequisite). Compare the stage's own criteria with the plan's global criteria that apply to it: two criteria that cannot both be met are a contradiction. Compare the stage's work, criteria, and validation commands with its Allowed Scope: work that the documents say lives in a path outside that scope (test environment setup, gate or check scripts, shared config) is a plan_order gap. Each quotes both or all the source texts with file:line. Write "None" when there are none. ` +
  `Before you report a gap, grep the requirement documents for an answer, including defaults in tables, and state in detail why no builder could choose safely. Give each gap an owner: requirements (no source says what the system must do or what the user sees here, or two requirement documents contradict each other on it; only the user can decide), ` +
  `plan_mismatch (the plan or Phase Spec says something different from requirements that are themselves clear), ` +
  `plan_order (the plan's stage order or scope leaves something this stage needs unbuilt or unbuildable, including a requirement the plan excludes from this stage without saying what the stage does instead), ` +
  `or technical (how to build what the requirements already say: a missing column, table, or field for behavior that is written down, or a technical choice other stages or stored data will depend on). ` +
  `When unsure between requirements and technical, ask: does the user have to say what the system should do? If the behavior is written and only its storage or mechanism is missing, it is technical. ` +
  `Not a gap: the status of an earlier stage, or anything in the plan's run records or status columns (do not cite them); something a source already settles anywhere in the documents you were pointed to (grep them before reporting); naming, paths, error codes, or scope wording a builder can settle from existing tables, enums, or conventions; a limit, default, or boundary case with a common practice that is easy to change later (list these in section 5 as "builder decides", one line each); a finer detail of text that was added to settle an earlier gap; style issues and wishes.\n` +
  `Quote; do not paraphrase a requirement or criterion. Return ok true, the path, and the gaps (as in section 6; [] for none), or ok false and why.`,
  { label: `brief:${stage}`, phase: 'Stages', schema: BRIEF, model: FALLBACK_MODEL, effort: BRIEF_EFFORT },
)

// After several rejected verifications the cause is often not the code. An independent agent
// reads the whole history and says where the fault lies. It changes nothing: the coordinator
// amends the spec, so a run cannot loosen its own criteria.
const reviewSpec = (stage, rejections, approach) => agent(
  `Stage ${stage} of ${args.plan} in repo ${args.repo} has been rejected by independent verification ${rejections.length} times. You took no part in building or verifying it. Decide where the fault lies. Change nothing in the repo.\n` +
  `Read the project's instruction files, the stage's Stage Plan row, its Phase Spec section, the global criteria it lists, and the parts of other documents the problems cite; read code only where a problem depends on it. ` +
  `The problems of each rejection, oldest first: ${JSON.stringify(rejections)}\n` +
  (approach ? `The approach the repairs were last told to follow: ${approach}\nSay whether it worked; do not repeat one that did not.\n` : '') +
  CONDITIONS + `\n` +
  `First trace the mechanism most problems sit in (a session, a timeout, a cache, a queue) back to the user's own words: recorded user decisions and quotes, not a design document AI wrote, however many documents repeat it. ` +
  `When the user never asked for it and it changes how people work with the system, the outcome is requirement, even if every problem is a real code defect: in detail, describe in plain words what a person does step by step today, the simplest way that would meet what the user did say, and ask which they want. ` +
  `When nobody using the system would notice the simpler way, the outcome is spec_wrong, with amendments that remove the mechanism. Keep a mechanism that safety, data integrity, or the user's words need.\n` +
  `Return one outcome:\n` +
  `- spec_wrong: the plan, Phase Spec, or a design document contradicts itself or another, omits something, is too vague to verify, or asks of this stage what belongs elsewhere (for example a whole guideline checked in one early stage). When repairs keep meeting new edge cases because the spec sets no limit (the range of a setting, how many tabs or devices at once), the missing limit is the omission: choose a sensible one. Put each change to make in amendments: the file and line, the text now, the new text, and why no user requirement changes.\n` +
  `- requirement: settling it would change what the system must do for its users, or a decision recorded as the user's. Only the user can decide: put the question and the options in detail.\n` +
  `- verifier_overreach: the spec is sound, but problems were reported that no criterion of this stage asks for.\n` +
  `- implementation: the spec is sound and the problems are real. Say in approach whether the problems are shrinking; if they are not, name the root cause in the code and a different way to fix it, not another list of patches. When the same rule keeps failing in one place after another, in this stage or in the code of earlier stages, the root cause is usually that each place implements the rule by hand: name the one shared mechanism that should own it and every place that should move onto it.\n` +
  `The user owns the requirements; the spec was written by AI and may be wrong. But never call the spec wrong only because it is hard to meet. ` +
  `For verifier_overreach and implementation, put in problems those of the last rejection that still must be fixed in this stage, and in followups those that need not be. A problem that loses or falsifies data or opens a security hole always must be fixed, and so must one that blocks an operation under the conditions above. Use [] or "" for a field that does not apply.`,
  { label: `spec-review:${stage}`, phase: 'Stages', schema: REVIEW, model: BUILD_MODEL, effort: VERIFY_EFFORT },
)

// Verify a committed stage, repair it while the verdict is rejected, then mark it Complete.
// Rejections are counted over the stage's whole life: `past` (args.history) carries them
// from earlier runs, and every entry returns them in `history`. After every
// SPEC_REVIEW_AT rejections the spec is reviewed (`reviewed` holds the count at the last review);
// at MAX_REJECTIONS the stage stops, unless the review due then leaves nothing to repair. A verifier that could not
// run does not count. Status 'passed' means the stage is Complete. `side` marks a stage built
// beside others: its repair checks only its Depends On stages, and a repair that finds the fix
// lies outside the stage (another stage's code or criterion) goes to the acceptance analyst.
const MAX_REJECTIONS = Math.max(1, args.maxRejections ?? 6)
const SPEC_REVIEW_AT = Math.max(1, args.specReviewAt ?? 3)
const check = async (stage, built, rulings, side, past = {}) => {
  const history = {
    rejections: [...(past.rejections ?? [])],
    reviewed: past.reviewed === true ? SPEC_REVIEW_AT : Number(past.reviewed ?? 0), // older histories hold true or false
    reset: past.reset ?? false,
    open: past.open ?? [],
    approach: past.approach ?? '',
    excluded: [...(past.excluded ?? [])],
    followups: [...(past.followups ?? [])],
  }
  return { ...(await checkLoop(stage, built, rulings, side, history)), history }
}
const checkLoop = async (stage, built, rulings, side, history) => {
  const judge = async () => {
    const v = await verify(stage, built.commit, rulings, { ids: built.contracts, open: history.open, excluded: history.excluded })
    if (v.verifier_ok) history.followups = [...new Set([...history.followups, ...(v.followups ?? [])])]
    return v
  }
  if (history.rejections.length >= MAX_REJECTIONS) return { stage, status: 'rejected', run: built, detail: `already rejected ${history.rejections.length} times` }
  log(`${stage}: independent verification`)
  let verdict = await judge()
  if (!verdict.verifier_ok) return { stage, status: `verifier_${verdict.failure}`, run: built, verdict }
  const ruledAll = []
  const fixed = []
  while (!accepted(verdict, built.contracts)) {
    const extra = ruledAll.length ? { rulings: ruledAll } : {}
    let problems = gaps(verdict, built.contracts)
    history.rejections.push(problems)
    history.open = problems
    const count = history.rejections.length
    log(`${stage}: verification rejected, ${count} of at most ${MAX_REJECTIONS}`)
    let review = null
    if (count - history.reviewed >= SPEC_REVIEW_AT) {
      log(`${stage}: rejected ${count} times, reviewing the spec`)
      review = await reviewSpec(stage, history.rejections, history.approach)
      // No result: repair as usual; the next rejection asks for the review again.
      if (review) history.reviewed = count
      else log(`${stage}: the spec review returned no result`)
      if (review?.outcome === 'requirement') return { stage, status: 'requirement_conflict', run: built, verdict, review, detail: review.detail, ...extra }
      // The count restarts once per stage; a second wrong spec goes to the user.
      if (review?.outcome === 'spec_wrong') return { stage, status: history.reset ? 'rejected' : 'spec_wrong', run: built, verdict, review, gaps: problems, ...extra }
      if (review) {
        log(`${stage}: spec review says ${review.outcome}`)
        problems = review.problems
        history.approach = review.approach
        history.open = problems
        history.excluded.push(...review.followups)
        history.followups = [...new Set([...history.followups, ...review.followups])]
      }
    }
    if (count >= MAX_REJECTIONS && !(review && problems.length === 0)) return { stage, status: 'rejected', run: built, verdict, ...(review ? { review } : {}), gaps: problems, ...extra }
    // Nothing left to repair after the review: verify again with its exclusions.
    if (problems.length === 0) {
      verdict = await judge()
      if (!verdict.verifier_ok) return { stage, status: `verifier_${verdict.failure}`, run: built, verdict, ...extra }
      continue
    }
    // A stage verified only in this run may have a brief older than its contract.
    await brief(stage, args.repo)
    const repair = await agent(
      `Read ${RUNNER} and follow it in unattended mode, as a repair run (see its Repair Runs section). Stage ${stage} of ${args.plan} failed independent verification. ` +
      briefNote(stage) + LONG_RUN +
      (side ? `It was built beside other stages, so its prerequisites are its Depends On stages only. ` : '') +
      (fixed.length ? `Earlier repairs of this stage already fixed: ${JSON.stringify(fixed)}. ` : '') +
      `Each problem breaks a rule (a requirement, an interaction rule, a validation rule): fix the rule everywhere the stage applies it, not only the place named, with a reproducing test for each place you fix. ` +
      (history.rejections.length > 1 ? `All rejections so far, oldest first: ${JSON.stringify(history.rejections)}. If a problem breaks a rule that an earlier rejection also named, another local patch is not the fix: move the rule into one shared mechanism, tested once there, and make every place in the Allowed Scope that applies it use that mechanism, including pages or modules of earlier stages. ` : '') +
      (history.approach ? `A review of the rejections recommends this approach; follow it unless it is already done: ${history.approach} ` : '') +
      `Never invent a value the spec marks as the user's to decide: a fix that needs one is a critical_gap. ` +
      `Stay inside the stage contract, commit the fix, and return ${JSON.stringify(built.contracts)} in contracts. The problems: ` +
      JSON.stringify(problems),
      { label: `repair:${stage}`, phase: 'Stages', schema: RESULT, model: BUILD_MODEL, effort: BUILD_EFFORT },
    )
    if (repair && repair.terminal === 'completed' && repair.commit) {
      // A repair cannot change which contracts the stage is judged on.
      built = { ...repair, contracts: built.contracts.length > 0 ? built.contracts : repair.contracts }
    } else if (side && repair && repair.terminal === 'critical_gap') {
      const ruled = await rule(stage, null, `independent verification found ${JSON.stringify(problems)}, and the repair run found the fix lies outside the stage: ${repair.summary}`)
      if (!ruled || ruled.status !== 'merged' || !ruled.commit) {
        const status = ruled && ['requirement_conflict', 'external_interface'].includes(ruled.status) ? ruled.status : 'rejected'
        return { stage, status, run: built, verdict, repair, detail: ruled?.detail ?? 'the acceptance analyst returned no result', ...extra }
      }
      ruledAll.push(...ruled.rulings)
      rulings = [...rulings, ...ruled.rulings]
      built = { ...built, commit: ruled.commit }
    } else {
      // The repair closed as a gap, blocked, or failed: its run record says why.
      return { stage, status: 'stopped', run: repair, verdict, gaps: problems, ...extra }
    }
    fixed.push(...problems)
    verdict = await judge()
    if (!verdict.verifier_ok) return { stage, status: `verifier_${verdict.failure}`, run: built, verdict, ...(ruledAll.length ? { rulings: ruledAll } : {}) }
  }
  const extra = ruledAll.length ? { rulings: ruledAll } : {}
  const by = { verifier: verdict.verifier, ...(verdict.fallbackFrom ? { fallbackFrom: verdict.fallbackFrom } : {}) }
  const marked = await markComplete(stage, built.commit, verdict.verifier, verdict.checks, history.followups)
  if (!marked || !marked.ok) return { stage, status: 'mark_failed', verifiedCommit: built.commit, marked, ...by, ...extra }
  log(`${stage} passed`)
  return { stage, status: 'passed', verifiedCommit: built.commit, statusCommit: marked.commit, summary: built.summary, ...by, ...extra }
}

// ---- One stage at a time, in the main worktree ---------------------------------------------

const runAlone = async (stage) => {
  let built
  if (awaiting[stage]) {
    built = { terminal: 'completed', commit: '', contracts: awaiting[stage], summary: 'committed by an earlier run; verification only' }
  } else {
    log(`${stage}: writing the stage brief`)
    await brief(stage, args.repo)
    log(`${stage}: building (progress: ${PROGRESS})`)
    built = await agent(
      `Read ${RUNNER} and follow it in unattended mode. Source document: ${args.plan}. Run stage ${stage} only. ` +
      briefNote(stage) + LONG_RUN +
      `Return in contracts ${CONTRACT_IDS}.`,
      { label: `run:${stage}`, phase: 'Stages', schema: RESULT, model: BUILD_MODEL, effort: BUILD_EFFORT },
    )
    if (!built || built.terminal !== 'completed' || !built.commit) return { stage, status: 'stopped', run: built }
  }
  // A stage left awaiting verification by a side-by-side round brings its rulings along.
  const earlier = awaiting[stage] ? args.awaitingRulings?.[stage] ?? [] : []
  return check(stage, built, earlier, earlier.length > 0, args.history?.[stage] ?? args.awaitingHistory?.[stage])
}

// ---- Several stages side by side, each in its own worktree --------------------------------

const safe = (id) => id.replace(/[^A-Za-z0-9._-]/g, '-')
// A path with * counts as the folder that holds the first part with *: src/user*.ts is src.
const normPath = (p) => p.replace(/\\/g, '/').replace(/^\.\//, '').replace(/[^/]*\*.*$/, '').replace(/\/$/, '').toLowerCase()
const scopeOf = (id) => (graph?.[id]?.scope ?? []).map(normPath)
// Same rule as check-stage-plan.mjs: equal paths, one inside the other, or the whole repo.
// A stage with no Allowed Scope may touch anything, so it overlaps every stage.
const overlaps = (a, b) => a.length === 0 || b.length === 0 || a.some((x) => b.some((y) =>
  x === '' || x === '.' || y === '' || y === '.' || x === y || x.startsWith(`${y}/`) || y.startsWith(`${x}/`)))

// The next stages to run: the first remaining stage, plus ready stages that can run beside it.
// A stage awaiting verification, one the graph does not describe, and the plan's last stage
// (integration, which tests everything before it together) always run alone.
// A stage is also not ready while an interface it consumes comes from a stage not done yet,
// even if its Depends On leaves that stage out.
const LAST = args.stages[args.stages.length - 1]
const producer = {}
for (const [id, node] of Object.entries(graph ?? {})) for (const name of node.produces ?? []) producer[name] ??= id
const nextBatch = (remaining, isDone) => {
  const first = remaining[0]
  if (width === 1 || awaiting[first] || !graph[first] || first === LAST) return [first]
  const batch = [first]
  for (const id of remaining.slice(1)) {
    if (batch.length >= width) break
    if (awaiting[id] || !graph[id] || id === LAST) continue
    if (!(graph[id].dependsOn ?? []).every(isDone)) continue
    if (!(graph[id].consumes ?? []).every((c) => /^external:/i.test(c) || !producer[c] || producer[c] === id || isDone(producer[c]))) continue
    if (batch.some((b) => overlaps(scopeOf(b), scopeOf(id)))) continue
    batch.push(id)
  }
  return batch
}

const prepare = (batch) => agent(
  `In repo ${args.repo}, prepare one git worktree per stage so that stages ${batch.join(', ')} of ${args.plan} can be built at the same time. ` +
  `First check that ${args.repo} is on the plan's own branch (not the default branch) with a clean worktree; if not, create nothing and return ok false with the reason. ` +
  `Then, for each stage, from the plan branch's current commit, run git worktree add "<path>" -b "<plan branch>--stage-<id>", with these paths and ids: ` +
  batch.map((s) => `${s} at ${root}/${safe(s)} with id ${safe(s)}`).join('; ') + '. ' +
  `If a path or branch already exists, do not reuse or remove it: stop and return ok false naming it, with every worktree you did create. ` +
  `Return ok, and for each worktree created its stage, path, and branch.`,
  { label: `worktrees:${batch.join('+')}`, phase: 'Stages', schema: WORKTREES, model: LIGHT_MODEL, effort: LIGHT_EFFORT },
)

const buildIn = async (stage, wt, batch) => {
  await brief(stage, wt.path)
  return buildInAgent(stage, wt, batch)
}
const buildInAgent = (stage, wt, batch) => agent(
  `Read ${RUNNER} and follow it in Parallel Mode (see its Parallel Mode section). Source document: ${args.plan}; use its copy inside your worktree, at the same path relative to the repo root. Run stage ${stage} only. ` +
  briefNote(stage) + LONG_RUN +
  `Your worktree is ${wt.path}, on branch ${wt.branch}: run every command there. Stages ${batch.filter((s) => s !== stage).join(', ')} are being built at the same time in other worktrees. ` +
  `Return in contracts ${CONTRACT_IDS}, and in interfaces the files of every interface another stage produces or consumes that you changed ([] if none).`,
  { label: `run:${stage}`, phase: 'Stages', schema: RESULT, model: BUILD_MODEL, effort: BUILD_EFFORT },
)

// How a merge or a ruling is concluded, whoever concludes it: the stage's status, its run
// record, the rulings ledger, and one commit.
const conclude = (stage, merging) =>
  `${merging ? 'In the same commit as the merge' : 'In one new commit'}: set stage ${stage}'s status in the Stage Plan to \`Awaiting Verification\`; append to the stage's run record that it was built beside other stages and merged into the plan's branch, listing every ruling; ` +
  `and append every ruling to ${LEDGER} (create it with a one-line heading if it is missing), each with the stage, what conflicted, the decision, and the requirement text it cites${merging ? '' : '; mark any earlier ruling there that this one replaces as superseded'}. ` +
  `Commit with the project's commit message convention, or \`${merging ? `merge(stage): ${stage}` : `fix(stage): ruling for ${stage}`}\` if it has none. Return every ruling in rulings and the commit hash in commit.`
// How work on the plan's branch starts: by merging the stage branch, or, when it is already
// merged, by working on top of it. Either way the main worktree must be clean again on return.
const start = (wt) => wt
  ? `Check that ${args.repo} is on the plan's own branch with a clean worktree (if not, return failed). Then bring the stage in with exactly \`git merge --no-ff --no-commit ${wt.branch}\`, and no other command (no pull, rebase, or cherry-pick). ` +
    `If that command is denied permission, return merge_denied. Once the merge has started, if you return anything but merged, run \`git merge --abort\` first.`
  : `The stage is already merged into the plan's branch in ${args.repo}; work there, in new commits. If you return anything but merged, first restore every file you changed so the worktree is clean.`
const fullTests = `Run the project's full test command. ${LONG_RUN}A failure listed in the baseline of the merged stages' run records is not caused by the merge; fix every other failure.`
const others = (stage, batch) => batch.filter((s) => s !== stage).join(', ')

const integrate = (stage, wt, built, merged, batch) => agent(
  `You merge stage ${stage} of ${args.plan} into the plan's branch, in the main worktree ${args.repo}. It was built on branch ${wt.branch} beside stages ${others(stage, batch)}; ` +
  (merged.length ? `stages ${merged.join(', ')} are already merged. ` : 'it is the first of them to merge. ') +
  (built.interfaces?.length ? `Its runner reported changing these interface files: ${built.interfaces.join(', ')}. ` : '') + '\n' +
  `1. ${start(wt)}\n` +
  `2. Resolve every conflict yourself; never ask:\n` +
  `   - lockfiles and other generated files: take either side, then regenerate them with the project's own tool;\n` +
  `   - registries, route tables, lists, config keys, imports: keep both sides' entries;\n` +
  `   - code: merge by what each stage's Phase Spec section requires, so every merged stage's acceptance contracts can still hold.\n` +
  `   Each resolution is a ruling of kind merge_conflict: the file, what conflicted, how you resolved it, and the spec text it follows.\n` +
  `3. ${fullTests} Fix failures the merge itself caused (a lost import, a duplicate registration) the same way.\n` +
  `4. Never change an interface or an acceptance criterion yourself. In these cases abort the merge and return, with the evidence in detail and no rulings:\n` +
  `   - needs_interface: the stages disagree on an interface this plan creates (one a stage Produces, or Consumes without \`external:\`): name it, each side's version, and the files.\n` +
  `   - needs_acceptance: a failure shows one stage's code breaking another stage's acceptance contract, or the merge cannot hold unless an acceptance behaviour changes: name the contracts and both sides.\n` +
  `   - external_interface: the merge would change an external interface (in the Stage Plan's External Interfaces table, or used outside this plan) beyond what that table records.\n` +
  `   - failed: anything else you cannot resolve, such as a failure with no clear cause.\n` +
  `5. Otherwise conclude the merge. ${conclude(stage, true)} Return status merged.`,
  { label: `merge:${stage}`, phase: 'Stages', schema: MERGED, model: BUILD_MODEL, effort: BUILD_EFFORT },
)

const negotiate = (stage, wt, conflict, rejected) => agent(
  `Stages of ${args.plan} disagree on an interface this plan creates. Stage ${stage} (branch ${wt.branch}) could not merge into the plan's branch in ${args.repo}: ${conflict}\n` +
  (rejected ? `A version agreed earlier is merged, but an independent check rejected it: ${JSON.stringify(rejected)}\n` : '') +
  `You did not build either side. Settle the interface for both of them:\n` +
  `1. Read the Stage Plan rows and Phase Spec sections of every stage that produces or consumes it, including stages not built yet, and the requirement sources those sections cite.\n` +
  `2. Choose the version that meets every one of those requirements: either side's, or a new one. Return without changing anything when: the requirements conflict, or say nothing that decides it (requirement_conflict, quoting them); ` +
  `the only workable version changes an external interface beyond the Stage Plan's External Interfaces table (external_interface); or the disagreement is really about acceptance behaviour, not the interface (needs_acceptance, with the evidence).\n` +
  `3. ${start(rejected ? null : wt)} ` +
  (rejected ? `Revise the interface on both sides: ` : `Resolve conflicts as a merge normally would, and apply the agreed version to both sides: `) +
  `the interface file, the provider, the consumer, and their tests. If the interface's name or shape changed, update the Produces and Consumes cells of the Stage Plan to match. ${fullTests}\n` +
  `4. The agreed interface is a ruling of kind interface: the versions each side had, the agreed one, and the requirement text it rests on. ${conclude(stage, !rejected)} ` +
  `Return status merged, with the agreed interface (its file and shape) in detail.`,
  { label: `negotiate:${stage}`, phase: 'Stages', schema: MERGED, model: BUILD_MODEL, effort: BUILD_EFFORT },
)

const checkInterface = (stage, agreed) => agent(
  `While stage ${stage} of ${args.plan} was merged in ${args.repo}, an interface between stages was renegotiated: ${agreed}\n` +
  `You took no part in it. Judge whether the interface now on the plan's branch still meets the requirements: read the requirement sources and the Phase Spec sections of every stage that produces or consumes it, including stages not built yet, and compare them with the interface. ` +
  `Do not edit anything. Return ok true only if every requirement is met; otherwise put each unmet requirement in problems, quoting it.`,
  { label: `check-interface:${stage}`, phase: 'Stages', schema: CHECKED, model: BUILD_MODEL, effort: BUILD_EFFORT },
)

// wt is the stage's worktree when the conflict shows up while merging; null when the stage is
// already merged and verification found the conflict.
const rule = (stage, wt, conflict) => agent(
  (wt
    ? `Merging stage ${stage} of ${args.plan} (branch ${wt.branch}) into the plan's branch in ${args.repo} conflicts with acceptance behaviour: ${conflict}\n`
    : `Stage ${stage} of ${args.plan} was built beside other stages and merged into the plan's branch in ${args.repo}, and it conflicts with acceptance behaviour: ${conflict}\n`) +
  `You built none of these stages. Decide from the requirements, not from the code:\n` +
  `1. For each acceptance criterion involved, find the requirement behind it: the stage's Phase Spec section and the PRD or requirements document it cites. Quote the exact text.\n` +
  `2. Rule on each criterion:\n` +
  `   - fix_acceptance: the criterion contradicts its requirement. Correct it in the Phase Spec, keeping its id, with a note quoting the requirement and saying this ruling corrected it.\n` +
  `   - fix_code: the criterion matches its requirement, so the code is wrong.\n` +
  `   Return without changing anything when the requirements themselves conflict, or say nothing that decides it (requirement_conflict, with the quotes), or the conflict is really about an interface this plan creates (needs_interface, with the evidence).\n` +
  `3. ${start(wt)} Make the code meet every criterion as ruled, test first: a test that fails before the fix and passes after. ${fullTests}\n` +
  `4. Each criterion you ruled on is a ruling of kind acceptance: the criterion, fix_acceptance or fix_code, and the quoted requirement. ${conclude(stage, Boolean(wt))} Return status merged.`,
  { label: `rule:${stage}`, phase: 'Stages', schema: MERGED, model: BUILD_MODEL, effort: BUILD_EFFORT },
)

const restore = (stage) => agent(
  `In ${args.repo}, merging stage ${stage} of ${args.plan} did not finish. Make sure no merge is left in progress: if \`git rev-parse -q --verify MERGE_HEAD\` succeeds, run \`git merge --abort\`. Discard nothing else. ` +
  `Then return ok true only if the worktree is clean and on the plan's branch; otherwise ok false, with the output of git status in summary.`,
  { label: `restore:${stage}`, phase: 'Stages', schema: MARKED, model: LIGHT_MODEL, effort: LIGHT_EFFORT },
)

const noResult = (who) => ({ status: 'failed', detail: `the ${who} returned no result`, rulings: [] })

// Negotiate an interface, have a separate agent check it, and allow one revision.
// Rulings of a version the checker rejected are returned as superseded.
const settleInterface = async (stage, wt, conflict) => {
  let kept = []
  const superseded = []
  let n = await negotiate(stage, wt, conflict, null)
  let lastCommit = ''
  for (let round = 1; ; round++) {
    if (!n) return { ...noResult('interface negotiator'), commit: lastCommit, rulings: kept, superseded }
    if (n.status !== 'merged') return { ...n, commit: lastCommit, rulings: kept, superseded }
    if (!n.commit) return { status: 'failed', detail: 'the negotiator reported merged without a commit', commit: lastCommit, rulings: kept, superseded }
    superseded.push(...kept)
    kept = n.rulings
    lastCommit = n.commit
    const c = await checkInterface(stage, n.detail)
    if (c && c.ok) return { ...n, rulings: kept, superseded }
    const problems = c ? c.problems : ['the interface checker returned no result']
    if (round === 2) return { status: 'interface_disputed', commit: n.commit, detail: problems.join('; '), rulings: kept, superseded }
    n = await negotiate(stage, wt, conflict, { agreed: n.detail, problems })
  }
}

// Merge one stage. An interface or acceptance conflict goes to fresh agents; either may hand
// it to the other once.
const settle = async (stage, wt, built, merged, batch) => {
  let m = (await integrate(stage, wt, built, merged, batch)) ?? noResult('integrator')
  if (m.status !== 'merged') m = { ...m, rulings: [] }
  const superseded = []
  for (let hop = 0; hop < 2 && (m.status === 'needs_interface' || m.status === 'needs_acceptance'); hop++) {
    const next = m.status === 'needs_interface'
      ? await settleInterface(stage, wt, m.detail)
      : (await rule(stage, wt, m.detail)) ?? noResult('acceptance analyst')
    superseded.push(...(next.superseded ?? []))
    m = next.status === 'merged' || next.status === 'interface_disputed' || next.commit ? next : { ...next, rulings: [] }
  }
  if (m.status === 'needs_interface' || m.status === 'needs_acceptance') m = { ...m, status: 'failed', detail: `still ${m.status} after the interface and acceptance agents: ${m.detail}` }
  if (m.status === 'merged' && !m.commit) m = { ...m, status: 'failed', detail: 'reported merged without a commit' }
  return { ...m, rulings: m.rulings ?? [], superseded }
}

const runSideBySide = async (batch, rulings) => {
  log(`building ${batch.join(' + ')} side by side`)
  const ready = await prepare(batch)
  const wts = batch.map((s) => ready?.worktrees?.find((w) => w.stage === s))
  if (!ready || !ready.ok || wts.some((w) => !w)) {
    width = 1
    log(`worktrees could not be prepared (${ready?.reason ?? 'no result'}); running the remaining stages one at a time`)
    return { fallback: { batch, reason: ready?.reason ?? 'the worktree agent returned no result', leftover: ready?.worktrees ?? [] } }
  }

  const builds = await parallel(batch.map((s, i) => () => buildIn(s, wts[i], batch)))

  const entries = {}
  const merged = []
  let head = ''
  let dirty = null
  for (let i = 0; i < batch.length; i++) {
    const stage = batch[i]
    const built = builds[i]
    if (!built || built.terminal !== 'completed' || !built.commit) {
      entries[stage] = { stage, status: 'stopped', run: built, worktree: wts[i] }
      continue
    }
    if (dirty) {
      entries[stage] = { stage, status: 'not_merged', run: built, worktree: wts[i] }
      continue
    }
    const m = await settle(stage, wts[i], built, merged.map((x) => x.stage), batch)
    rulings.push(...m.rulings, ...m.superseded.map((r) => ({ ...r, superseded: true })))
    if (m.commit) head = m.commit
    if (m.status === 'merged') {
      merged.push({ stage, built: { ...built, commit: m.commit }, rulings: m.rulings, wt: wts[i] })
      continue
    }
    entries[stage] = { stage, status: m.status === 'failed' ? 'merge_failed' : m.status, run: built, detail: m.detail, mergeCommit: m.commit, worktree: wts[i] }
    const r = await restore(stage)
    if (!r || !r.ok) {
      dirty = r?.summary ?? 'the restore agent returned no result'
      entries[stage].dirtyWorktree = dirty
    }
  }

  if (merged.length > 0) {
    const cleaned = await agent(
      `In repo ${args.repo}, these stage branches are merged into the plan's branch: ` +
      merged.map((x) => `${x.wt.branch} (worktree ${x.wt.path})`).join('; ') + '. ' +
      `For each, run git worktree remove "<path>", then git branch -d <branch>. Use no force option: if either command refuses, leave that one in place and say why. Return ok and a summary.`,
      { label: `cleanup:${batch.join('+')}`, phase: 'Stages', schema: MARKED, model: LIGHT_MODEL, effort: LIGHT_EFFORT },
    )
    if (!cleaned || !cleaned.ok) log(`worktree cleanup incomplete: ${cleaned?.summary ?? 'no result'}`)
  }

  // Verify the merged stages on the merged result, in plan order. After one fails, or when the
  // main worktree was left dirty, the rest stay committed at Awaiting Verification for a rerun.
  let failed = Boolean(dirty)
  for (const x of merged) {
    if (failed) { entries[x.stage] = { stage: x.stage, status: 'awaiting_verification', mergeCommit: x.built.commit, rulings: x.rulings }; continue }
    const e = await check(x.stage, { ...x.built, commit: head }, x.rulings, true, args.history?.[x.stage])
    if (e.rulings) rulings.push(...e.rulings)
    entries[x.stage] = e
    if (e.status !== 'passed') failed = true
  }
  return { entries: batch.map((s) => entries[s]) }
}

// ---- Main loop -----------------------------------------------------------------------------

const results = []
const rulings = []
const notes = []
const remaining = [...args.stages]
const passed = new Set()
const isDone = (id) => passed.has(id) || !args.stages.includes(id)

// Gap scan: write the next stages' briefs before building anything, a few at a time, and
// stop if any reports a gap, so all of them are settled at once.
if (SCAN) {
  const toScan = args.stages.filter((s) => !awaiting[s]).slice(0, SCAN_AHEAD)
  log(`scanning ${toScan.length} stage(s) for spec gaps before building`)
  const scanned = []
  for (let i = 0; i < toScan.length; i += 4) {
    const part = toScan.slice(i, i + 4)
    const out = await parallel(part.map((s) => () => brief(s, args.repo)))
    part.forEach((s, j) => scanned.push({ stage: s, ok: Boolean(out[j]?.ok), path: briefPath(s), gaps: out[j]?.gaps ?? [], summary: out[j]?.summary ?? 'the brief agent returned no result' }))
  }
  const gaps = scanned.filter((x) => x.gaps.length > 0)
  if (SCAN === 'only' || gaps.length > 0) {
    if (gaps.length > 0) log(`spec gaps in ${gaps.map((x) => x.stage).join(', ')}: nothing was built`)
    return { stoppedAt: gaps.length > 0 ? gaps[0].stage : null, scanOnly: SCAN === 'only', results: [], rulings, notes, scan: scanned }
  }
}

while (remaining.length > 0) {
  const batch = nextBatch(remaining, isDone)
  let entries
  if (batch.length === 1) {
    entries = [await runAlone(batch[0])]
  } else {
    const out = await runSideBySide(batch, rulings)
    if (out.fallback) { notes.push(out.fallback); continue }
    entries = out.entries
  }
  for (const e of entries) {
    results.push(e)
    if (e.status === 'passed') {
      passed.add(e.stage)
      remaining.splice(remaining.indexOf(e.stage), 1)
    }
  }
  const stop = entries.find((e) => e.status !== 'passed')
  if (stop) return { stoppedAt: stop.stage, results, rulings, notes }
}
return { stoppedAt: null, results, rulings, notes }
