---
name: phase-dev-runner
description: Run, continue, or repair one stage of a staged plan, with Codex reviewing the plan and the diff, then commit it. For a whole plan, use phased-automation-runner. Use only when the user asks to run, continue, or repair a stage; never start it on your own judgment.
---

# Phase Dev Runner

Run exactly one stage of a staged plan: implement it, prove every acceptance contract with evidence, have Codex review the plan and the diff, then commit the stage with its status and run record. Claude implements; Codex only reviews. By default Antigravity writes the code under Claude's direction, and Claude still owns everything else.

## Hard Rules

These hold in every run; the sections below say how.

- **One stage.** Run exactly one stage unless the user explicitly overrides the stage boundary. Follow prerequisite order unless the user explicitly asked for a non-sequential repair task.
- **Always close.** A selected stage ends with exactly one terminal result and a passed Closing Gate. Never stop after partial investigation, implementation, or validation, and never leave `In Progress` standing in for `Blocked`, `Critical Gap`, or `failed`.
- **The manifest is the only authority.** Scope, acceptance, and gates come from the Stage Execution Manifest. Inspect the current code before implementing, and modify no unrelated code or docs. Anything outside the manifest is an advisory observation: record it; never act on it or turn it into a gate.
- **Every clause of a contract.** A contract is met only when each of its clauses is (a condition, a source the content must come from, a limit), each with its own evidence; a gate passing proves only what that gate checks. An unmet clause is work to do, and a clause the sources make impossible is a gap; neither is ever an observation, and neither contract is a pass. For a gap, close as `critical_gap` (unattended) or settle it as Working Modes says (attended), quoting the clause and the sources. A requirement the stage cites, directly or through its Phase Spec, is part of the manifest even when the Phase Spec splits the work differently; when the two disagree, that is this gap, not a choice for you to make. (A general pointer to a guideline is no such requirement; see Rule checklists.) Stop the moment you see it, at any step: do not pick one source and build the rest of the stage, and do not carry it to the end as an observation. Every step after it is wasted, and the coordinator's verification will reject the stage anyway.
- **Complete means proven.** Mark a stage `Complete` only when every applicable contract is `pass`, required validation is complete, no contract is `fail` or `not_run`, the tests of every part the stage changed pass, and, in the plan's last stage, the project's full test suite shows no failure beyond the plan's baseline (step 11 says how an unstable test counts). A partial local check proves only the contracts it covers. Failed, blocked, or partially validated work is never `Complete`.
- **A run does not settle its own gaps.** In an unattended run, never resolve a `Critical Gap`: the coordinator does, or the user when a requirement is at stake. Never mark `Blocked` without the Root Cause Analysis Gate proving an external condition. Whenever any command, validation, dependency, or environment operation fails, at any step, read [references/root-cause-analysis.md](references/root-cause-analysis.md) and follow it before choosing a terminal result.
- **User changes are theirs.** Never delete, reset, or overwrite them, and never work on top of unexpected worktree changes without explicit permission.
- **Codex reviews, never edits.** Run both Codex gates (a repair run skips Gate A; see Repair Runs; a coordinator run skips Gate B; see Coordinator Runs). Codex never edits files, commits, or changes a stage status. Do not skip a gate, or mark a stage `Complete` with an open `high` Codex issue, unless the user approved it in an attended run. When Codex cannot run, a fallback reviewer takes the gate (see `codex-review.md`). When the Stage Plan says `Reviewer: claude`, neither Codex nor Antigravity is tried: a Claude subagent on another model takes every gate (see `codex-review.md`).
- **Commits.** Commit as `closing.md` says: one commit for a `completed` stage, one more per repair, only the status and run record for any other result. Never commit partial code, push, or merge.

## Keeping Context Small

Every tool call re-sends everything already in your context, so what you read early is paid for again on every later call. A stage takes about a hundred calls.

- **Stage brief.** When the coordinator gives you a stage brief, read it instead of whole design documents. Open a source document only at the line range the brief points to, or when the brief seems to disagree with the plan or the spec (the plan and spec win). Without a brief, list a document's headings with `grep -n '^#'` and read only the sections the stage cites; never read a whole document of more than 300 lines.
- **Read once, when needed.** Read each file once, with one tool (not `cat` and then Read). Read a reference when the step that names it starts, not before: `codex-review.md` and `closing.md` at step 4, `antigravity-coding.md` at step 10, `root-cause-analysis.md` only when something fails. Read an earlier stage's run record, a script, or a long spec only in the part you need (`grep -n`, then a line range).
- **Scripts.** The usage, output fields, and exit codes of `codex-check.sh`, `agy-run.mjs`, and `bg-run.mjs` are in `codex-review.md` and `antigravity-coding.md`. Do not read the scripts' source.
- **Long output.** Send the output of builds, test suites, and gates to a log file outside the repo, and print only the exit code and the last 40 lines. On a failure, `grep` the log for the failing part instead of printing all of it. Never print a whole log, lockfile, or generated file.
- **Waiting.** Run a command that may outlast one Bash call (Codex, Antigravity, a long test suite) through `bg-run.mjs`, and wait by asking it what the command is doing, as `antigravity-coding.md` shows: `running` means it is still working, however long; only `stalled` (no activity) or `overtime` ends the wait, after `stop`. Do not wait with sleep, Monitor, run_in_background, ps, or pgrep; never end your turn to wait for a notice, because an unattended agent that does so is made to return at once, with its work uncommitted; and do not check git status or logs between waits.
- **Files you wrote.** Do not read back a file you just wrote or edited; the tool would have failed if the change did not apply.

## Progress Line

When the coordinator gives you a progress file, the user watches it to see where the stage is. Append one line to it, `<HH:MM> <stage> <what>` (for example `14:05 S02 step 10: Antigravity code round 1 started`), when you start each workflow step, when you start or finish a wait of more than a few minutes, and when you close. Append only (`>>`); write nothing else there and never read it back.

## Terminal Results and Stage Status

| Terminal result | When | Stage status |
| --- | --- | --- |
| `completed` | every applicable acceptance contract passed | `Complete`; `Awaiting Verification` in an unattended run |
| `blocked` | an external dependency, permission, environment, or required input prevents completion | `Blocked` |
| `critical_gap` | a product, interface, architecture, prerequisite, or acceptance decision is missing that this run may not make | `Critical Gap` |
| `failed` | implementation or validation failed and cannot be safely resolved within the stage | `Failed`: needs direction before a retry |
| `skipped` | no stage was started: not eligible or unsafe worktree | unchanged; a log result only |

Use these statuses when the source document tracks status, spelled exactly as the source document defines them (for example lowercase `awaiting verification`): the names in this skill give the meaning, not the spelling. When the source document has no status for a result (for example no `Critical Gap`), use the one its own rules map it to, or else the closest one it defines, and name the mapping in the run record and in your result's summary. Change the status with one edit of that cell; add to the source document only what the closing step requires. `Pending` and `Ready` stages are eligible once their prerequisites are `Complete`. `In Progress` is the stage this run is working on. `Awaiting Verification` means an unattended run completed and committed the stage, but the coordinator's independent verification has not passed yet: it does not count as `Complete`, so the next stage may not run.

**Closing Gate.** Before ending any selected-stage run, confirm that the terminal result, stage status, acceptance evidence, run record, git state, and next action or required human intervention are all recorded. If the Closing Gate cannot be completed, report `failed` and preserve every available fact about the incomplete state.

## Working Modes

A run is unattended when a coordinator started it or its instructions say so. Otherwise it is attended. This skill is started only by the user; a coordinator the user started (such as `phased-automation-runner`'s workflow) telling you to follow it is that start, so follow it without stopping to question it.

- **Attended:** When a decision is missing, do not stop. If it is about what the system must do, or changes a decision the user made, ask. If the spec or plan is simply wrong and no requirement changes, propose the correction in one line, make it unless a project rule leaves it to the user, and go on; never loosen a criterion because it is hard to meet. Update the stage contract either way. Close as `critical_gap` or `blocked` only if the user cannot resolve it now. If the worktree has changes this run did not make, list them and ask before proceeding. Run one stage, verify and commit it yourself, then stop. Do not start the next stage until the user asks. Report the result, the commit, what is left unverified, and a recommended next step. Do not ask the user to merge until the whole plan is complete.
- **Unattended:** Never wait for an answer. A missing decision closes the run as `critical_gap`. Unexpected worktree changes close it as `skipped`. A `completed` stage gets the status `Awaiting Verification`, not `Complete`: the coordinator marks it `Complete` only after its independent verification passes.
- **Both:** Read the project's instruction files first. Their required checks and gates always apply and join the manifest as acceptance contracts, even if the stage contract does not name them.

## Workflow

Every command this skill runs, including readiness probes and validation, uses the project's own toolchain (for example `uv run`, not bare `python`). A "command not found" result, or exit 49 from the Windows Store `python` alias, is an environment problem: fix the invocation and rerun; it is never a test result.

Run every project command through the project's own entry scripts, or after loading the same environment they load (for example its env script), so toolchains, caches, and temp files go where the project puts them. Never run a tool bare in a way that writes to the user's home folder or a global cache. Run heavy commands (the full test suite, the full gate or check script, builds, dependency downloads) one at a time: never two at once, and never while Codex or Antigravity is running validation; a lock conflict or a timeout from overlapping runs is self-inflicted, not a finding.

1. Read the source document and parse the ordered stage list and statuses. If the coordinator gave a stage brief, read it now (see Keeping Context Small).
2. Select exactly one stage named by the user or coordinator. Do not select a later stage when an earlier non-`Complete` stage is `Blocked`, `Critical Gap`, or `Failed`.
3. Confirm every prior ordered stage is `Complete`, unless the user explicitly selected a non-sequential repair task. In Parallel Mode, or in a repair run whose instructions say the stage was built beside other stages, confirm only the stage's Depends On stages.
4. Read [references/codex-review.md](references/codex-review.md) and [references/closing.md](references/closing.md). Check Codex availability as `codex-review.md` says.
5. Inspect git status and handle unexpected changes as Working Modes says. A stash named `<this stage> interrupted` is an earlier agent's unfinished work: you may apply it (`git stash apply`, never drop it), but review its diff as if someone else wrote it and rerun every validation. If this is the plan's first stage and you are on the default branch or a branch the user owns, create the plan's branch now (not in Parallel Mode).
6. Mark the selected stage `In Progress` (not in Parallel Mode).
7. Compile or validate the Stage Execution Manifest (below), then clarify requirements, create the development plan, and extract the Acceptance Contract Matrix. Clarify from the stage, the source document, the existing code, and the user's constraints. Keep the plan concise: resolved requirements, files or modules likely to change, validation commands, risks, and the order of work. Save it only if the project's rules or the user ask for it; otherwise summarize it in the run record.
8. Run the Readiness and Direction Checks (below) against the manifest only. Close as `Blocked` or `Critical Gap` only when the manifest permits it.
9. Run Codex Gate A (plan review) and settle its findings.
10. Implement only the selected stage. Before changing a part (a module, a page, an endpoint), run its existing tests; where this stage changes the behaviour they check, change their expected results first, run them and record that they fail, then change the code. When the work fixes a defect (a bug the stage contract names, a Codex finding, or a problem from a rejected verification), first write a test that reproduces it, run it, and record the failing output; then fix it and run the same test until it passes. Unless the Stage Plan says `Code writer: claude` or the user said not to use Antigravity, read [references/antigravity-coding.md](references/antigravity-coding.md): you write the tests and Antigravity writes the code.
11. Run every validation needed to prove every applicable acceptance contract: the stage's Validation Commands, the tests of every part the stage changed and of the parts that use them, and the project's quick whole-project checks (type check, lint, build) when it has them. The full test suite runs only twice in a plan: before its first stage (the baseline, see Readiness) and once in its last stage, here, after everything else passes; never in a stage between them, also not in a repair run. Report every failure by name. Run a command that failed once more: a test that then passes is unstable. Fix it if this stage added or changed it or if its failure shows a product defect; otherwise record it as an observation. Any other failure that is not in the plan's baseline is a regression: fix it, or the stage cannot close as `completed`. In the last stage, find which stage caused it from the stages' commits before fixing it. A baseline failure is an advisory observation.
12. Run Codex Gate B (diff review) and settle its findings, unless this is a coordinator run (see Coordinator Runs).
13. Choose the terminal result and run the Closing Gate.
14. Write the run record with the terminal result, full acceptance matrix, Codex review results, and the root-cause analysis when any failure occurred.
15. Update the stage status per the table above (not in Parallel Mode).
16. Stage and commit only this run's permitted files, as `closing.md` says; record the commit hash.
17. If the selected stage was final and is `Complete`, report that staged development is finished and the plan's branch is ready for the user to accept and merge.

## Repair Runs

A repair run fixes named problems in a stage that was already implemented, for example after a rejected verification. It follows the workflow with three differences:
- Step 7 compiles the manifest but writes no new development plan: the named problems are the plan.
- Steps 8 and 9 (Readiness and Direction Checks, Gate A) are skipped; the stage passed them when it was built.
- Step 10 fixes only the named problems, each test-first. A problem that needs a change outside the stage contract, or a value the spec marks as the user's to decide, is a `critical_gap`. A style or technical value the spec merely leaves open is yours to choose: record it in the run record. A named problem that quotes no requirement and that no requirement supports (a test or coverage the verifier would have written differently) is not fixed: record why in the run record.

Steps 11 to 16 run in full, including Gate B on the fix and, only in the plan's last stage, the full test command (in a coordinator run, the coordinator's verification takes Gate B's place).

## Coordinator Runs

When a coordinator (such as `phased-automation-runner`) says an independent verification follows this run, with its own run of the validation commands and its own review of the diff:
- Skip Codex Gate B, also in repair runs; that verification is the stage's code review. Record in the run record that Gate B was left to the coordinator's verification. Gate A still runs.

## Parallel Mode

`phased-automation-runner` may run several stages at the same time, each in its own git worktree on its own branch. Its instructions say so and give the worktree path. Parallel Mode is unattended, with these differences:
- Work only inside the given worktree, on the branch it already has. Create, switch, or merge no branch.
- The prerequisites are the stage's Depends On stages, not every earlier stage: another stage may be running at the same time.
- Leave the Stage Plan unchanged: the coordinator records the stage's status after it merges the stage. Commit the scoped changes and this stage's run record only (see `closing.md`).
- If the stage needs a change to an interface that a stage being built at the same time produces or consumes, make it, and name the changed interface files in your result; the coordinator reconciles the other side when it merges. Changing a `Complete` stage's interface, or an external interface beyond the Stage Plan's External Interfaces table, is still a `critical_gap`.
- Run every validation inside the worktree. Install missing dependencies there with the lockfile frozen (for example `npm ci`, `uv sync --frozen`); never update a lockfile outside the stage's scope.
- The other stage's tests may be running at the same time. A failure from both using one database, port, or fixture at once is an environment problem, not a regression: rerun once, and if it persists, record it in the root-cause analysis and close as `blocked`.

## Stage Execution Manifest

The selected stage's explicit contract is the only authority for executable scope, acceptance contracts, external hard gates, and exclusions. Resolve it from (1) the stage's contract or table row, (2) the stage's dedicated section, and (3) only references that either of those names. Everything else in the plan (global design, deployment, operations, change logs) is background unless the stage explicitly incorporates it. Plan change logs are history, not a second authority: a changed requirement counts only once the stage contract reflects it. Project instruction files are the exception (see Working Modes).

When the plan has a Follow-ups section, the lines this stage's own contract covers belong to its work: fix them, and mark them done there (in Parallel Mode, in the run record). Leave the others.

Compile the manifest before the readiness check or any root-cause analysis. It lists the stage id, source locations, allowed scope, acceptance contract ids, external hard-gate ids, explicit exclusions, and allowed files or modules when known. Add nothing because it seems important or appears elsewhere in the plan. If the stage contract is missing or contradicts itself, close as `critical_gap` and name the conflicting sources.

Classify every issue you find as a `development_contract`, an `external_hard_gate`, or an `advisory_observation`. Only a manifest acceptance contract may affect `Complete`; only a manifest external hard gate may support `Blocked`; only a contradiction, ambiguity, or missing decision within the manifest may support `Critical Gap`. Record advisory observations in the run record with a suggested owner, but do not add work, alter the stage status, stop delegation, or expand the acceptance matrix because of them.

**Acceptance Contract Matrix.** Give each acceptance requirement in the manifest a stable id, and record its source location, assertion, evidence method, result, and evidence reference. Results are `pass`, `fail`, `not_run`, or `not_applicable`; `not_applicable` needs a source-grounded reason. The full matrix goes in the run record.

**Rule checklists.** When an acceptance or global criterion names a section of a rule document (a UI or interaction guideline, an error-handling, API, or accessibility convention), expand that section, and no other, into one matrix row per clause per surface this stage adds or changes (each form, dialog, page, endpoint), each with its own evidence, at step 7. The rows sit under the criterion's id; they are not new contract ids. Build and test against these rows. A general line such as "styles follow document X" is guidance for how you build, not a contract: follow it where the stage's work touches it, and add no feature only because X describes one.

## Readiness and Direction Checks

**Readiness**, before implementation. Check that:
- the artifacts this stage needs from earlier stages exist;
- the interfaces, types, fixtures, tests, or modules it requires exist;
- the source document's statuses and the code do not obviously contradict each other;
- the stage can be completed without doing another stage's core work;
- the worktree is safe to modify, and the validation commands are identifiable and safe to run;
- every path the stage's work and its gates will need to change is inside Allowed Scope: read the code of each gate or check script that will judge the stage's new files (for example a data-model or contract gate) far enough to know it accepts them, and find where each environment the stage relies on (test databases, accounts, fixtures) is set up;
- only in the plan's first stage (no earlier run record holds a plan baseline), and only after all the checks above pass: the project's full test command has run once on the unchanged code, and its failures are recorded by name in this run record as the **plan baseline**. Every later stage reads it from there and runs no full test before implementation. If the project has no test command, record that instead. Running it last means a gap found by reading costs no test run;
- if Antigravity writes the code, its `check` passes (see `antigravity-coding.md`); if not, you write the code, and that is no gap.

Classify the result:
- `No Gap`: proceed.
- `Minor Readiness Gap`: prerequisite or interface work that fits inside this stage. Implement the most suitable transition from the current code to the stage's target, within this stage, coherent enough that the next stage need not rework the same contract, and record it as `readiness_patch`.
- `Critical Gap`: a design, interface, or prerequisite problem that needs a decision from outside the run, including the cases listed below. Stop; do not auto-fix.

**Direction**, after readiness and before editing any file. Never implement from the stage document alone. Inspect the relevant code, tests, schemas, configuration, and docs to settle: the existing architecture, naming, module boundaries, validation gates, and test patterns; whether to extend existing modules or add new ones; any partial implementation to reuse; any conflict between the stage and the current code; and a concise approach for this run. Record the inspected files, the chosen direction, the reuse decision, and the risks in the run record. If the direction is unclear, close as `blocked` or `critical_gap`.

**Critical Gap** covers the decisions the agent must not make alone, including:
- an earlier completed stage's interface or core design would have to change;
- the stage's completion criteria or validation contract would have to change;
- a product decision is missing, or the requirement is ambiguous enough that implementation would be guesswork;
- the source document and the code severely disagree;
- the direction conflicts with established architecture;
- an external interface (one in the Stage Plan's External Interfaces table, used outside the plan) would change beyond what that table records;
- the work is another stage's core work.

Not a gap, unless a project rule says otherwise: a detail with a common practice that is easy to change later (a limit, a default, a path, a boundary case). Choose it and record it in the run record.

On a critical gap, stop implementing, touch no later stage, do not mark the stage `Complete`, record the evidence and proposed options in the run record, and leave the stage to whoever settles it. In an attended run, settle it as Working Modes says.
