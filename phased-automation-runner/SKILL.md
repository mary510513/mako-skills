---
name: phased-automation-runner
description: Run a whole staged plan automatically with the Workflow tool, in dependency order, independent stages side by side, each verified independently (Codex, or a fallback when it cannot run), ending with integration and regression testing. Not for a single stage; use phase-dev-runner for that.
disable-model-invocation: true
---

# Phased Automation Runner

Run a staged plan as one Workflow. Stages run in dependency order and each is independently verified; a stage starts only after the stages it depends on pass. Independent stages whose Allowed Scope does not overlap are built side by side, each in its own git worktree, then merged into the plan's branch one at a time. Any stage that does not pass stops the run.

Claude implements each stage (via `phase-dev-runner`, which also has Codex review the plan, and by default has Antigravity write the code under Claude's direction), and an independent verifier decides whether the stage passes. The verifier is Codex, in the `auto` mode of `codex-check.sh` (`codex exec --approve-for-me`): it starts from the workflow's own run of the validation, reruns what it doubts, reviews the diff, and decides what to check; Claude only passes its verdict along.

When Codex cannot run (not logged in, quota, an outage), the run does not stop. Each verification falls back in turn:
1. **Antigravity**, unless the user said not to use it (`Code writer: claude`). It works through `agy-run.mjs verify`, which lets it run only the stage's Validation Commands, the project's full test command, and read-only git, and write no file.
2. **A fresh Claude agent on a different model** from the one building the stages (`fallbackModel`).

A verifier that changes the worktree or is invoked wrongly stops the run; only unavailability falls through. Every verdict records who gave it.

A stage the runner completes in this workflow is committed with status `Awaiting Verification`. Only this workflow moves it to `Complete`, after the verdict passes.

## When The User Is Needed

The run resolves everything else itself: merge conflicts, negotiated interfaces, acceptance rulings (listed to the user at the end), and repairs of a rejected stage. It waits for the user only here; the details are in Preflight and After It Returns.

**Who settles a gap.** The user owns the requirements: what the system must do for its users, and every decision recorded as theirs. The plan, the Phase Spec, and the design documents were written by AI: when one is wrong, incomplete, or out of order and no requirement changes, you (the main session, never an agent inside the run) correct it following the project's rules, commit, rerun, and tell the user afterwards. A project rule that gives such a decision to the user wins. Never loosen a criterion only because it is hard to meet. This applies to every gap below, whether the scan, a builder, or a spec review found it.

| When | The user decides |
|---|---|
| Before the run | The remaining stage list; how to fix any Preflight failure; whether leftover stage worktrees and branches may be removed. |
| The git guard asks about a stage merge | Approve it, or decline (`merge_denied`: rerun with approval, or run that stage alone). |
| `rejected` (the last allowed rejection, or a second wrong spec), `merge_failed`, or `stopped` for a reason you cannot settle | How to go on with the stage. |
| `requirement_conflict`, or a `requirements` gap | What the system must do. |
| `external_interface` | The change to the external interface, recorded in the Stage Plan's External Interfaces table. |
| `interface_disputed` | Whether the negotiated interface stands. |
| No verifier can run: `verifier_unavailable` | Fix Codex or Antigravity (login, quota, model), then rerun. |
| `verifier_worktree_changed`, or an entry with `dirtyWorktree` | What happens to the changed files. |
| Every stage passed | Whether to merge the plan's branch. Pushing is always the user's. |

Claude handles `verifier_bad_args` and `mark_failed` itself; `not_merged` and `awaiting_verification` only wait for the next run. Neither Codex nor Antigravity being unavailable stops the run: Claude writes the code when Antigravity cannot, a fallback verifier steps in when Codex cannot, and the end report lists both.

## Preflight

Check all of these before starting. If one fails, tell the user what is wrong and do not start.

- The user asked for this run in their own words. This is what authorizes the Workflow.
- The plan has ordered stages, and each has a contract with scope and acceptance criteria. For a Stage Plan (a Stages table with a Spec column), run `node ~/.claude/skills/phase-dev-spec-planner/scripts/check-stage-plan.mjs <plan> --for-run --json`; any entry in `errors` stops the run until the plan is fixed. Keep its `stages` object: it is the `graph` the run uses to find stages that can be built side by side.
- Every stage's dependencies come before it.
- The last stage is integration: it tests the whole plan and confirms unchanged features still work. If it is missing, ask the user to add it, using `phase-dev-spec-planner` if needed.
- The current branch is the plan's own branch, not the default branch or a branch the user owns, and the worktree is clean. All stages commit to this one branch.
- The project's validation commands work in this environment, including any database or browser tests the stages rely on.
- If the checker's `codeWriter.writer` is `antigravity`, run `node ~/.claude/skills/phase-dev-runner/scripts/agy-run.mjs check` with `--review-model` and `--code-model` when it names them. If the check fails, tell the user that Claude will write the code instead and why; this does not stop the run.
- Codex is ready: `codex login status` reports logged in. Then run a trivial check through `~/.claude/skills/phase-dev-runner/scripts/codex-check.sh auto <repo> <this skill's codex-verdict.schema.json> <prompt file>`, asking Codex to run `git status` and one validation command, and confirm it exits 0 with JSON, really ran the commands, and leaves the worktree clean. If Codex cannot run, the user is here: tell them why, and start only if they agree to verification by the fallbacks.

When this run continues right after an earlier run of the same plan in this session, whose last stage passed Codex verification, and the only changes since are commits on the plan's branch that touch no build, test, toolchain, or environment file: the Codex trial check and the project's validation commands may be skipped, since that verification ran them. Say in the report which checks were skipped and on what evidence. Every other Preflight check still runs.

List the remaining stages, in order, and confirm them with the user. Skip stages already `Complete`. If an earlier stage is `Blocked`, `Critical Gap`, or `Failed`, stop and report it.

A stage at `Awaiting Verification` is committed but has not passed independent verification. Keep it in the list, and pass it in `awaiting` with the ids in its Acceptance IDs cell (for a plan without that column, the criteria ids from its run record; never rule-checklist rows). If it was merged in a side-by-side round, also pass its non-superseded rulings from `<plan>-rulings.md` in `awaitingRulings`, so the verifier checks them. The run then verifies it before building anything after it.

Pass every stage's entry in `<briefDir>/verification-history.json` in `history`, also for a stage that will be built again (see Rejection Count).

When the checker's `info` lists stages that can run at the same time:
- Each stage branch is merged back with `git merge <plan branch>--stage-<id>`, which the git guard hook lets through without asking. If it asks anyway and the user declines, the merge returns `merge_denied`.
- Run `git worktree list` and `git branch --list "*--stage-*"`. Worktrees or stage branches left by an earlier run hold that run's unmerged work, and while they exist no stage can be built side by side. Show them to the user and remove them (`git worktree remove`, then `git branch -D`) only when the user agrees; otherwise run one stage at a time.

## Run

Call the Workflow tool with `scriptPath` set to this skill's `workflow.js` (`~/.claude/skills/phased-automation-runner/workflow.js`, as an absolute path) and `args` set to `{ plan, repo, stages, awaiting, awaitingRulings, history, graph, maxParallel, worktreeRoot, antigravity, fallbackModel, buildModel, lightModel, briefDir, progressFile, scan }`, plus the optional ones below. If the tool does not accept the path, copy the file, unchanged, to a path it accepts, again at every start. Run the script unchanged.
- `plan`, `repo`: the plan path and the repo's absolute path;
- `stages`: the remaining stage ids in plan order;
- `awaiting`: an object mapping each `Awaiting Verification` stage id to its contract ids (`{}` when there are none);
- `awaitingRulings`: an object mapping such a stage id to its rulings (`{}` when there are none);
- `history`: the saved rejection history by stage id (`{}` when there is none);
- optional: `specReviewAt` (3) and `maxRejections` (6), see Rejection Count; `buildEffort` (`medium`), `lightEffort` (`low`), `briefEffort` (`medium`), `verifyEffort` (`high`), the reasoning effort per kind of agent. Change them only when the user asks;
- `graph`: the checker's `stages` object; leave it out for a plan that is not a Stage Plan, and the run is sequential;
- `maxParallel`: how many stages may be built at once, `2` unless the user asked otherwise;
- `worktreeRoot`: a folder beside the repo, not inside it, for the stage worktrees: `<repo's parent>/<repo name>.stages`;
- `antigravity`: `false` when the checker's `codeWriter.writer` is `claude` (the user said not to use Antigravity), otherwise leave it out;
- `buildModel`: the Claude model alias that builds and repairs stages, merges side-by-side stages, makes rulings, and reviews a spec; `opus` unless the user asked for another. The workflow's agents do not inherit this session's model: every agent names one.
- `lightModel`: the alias for agents that only relay a Codex or Antigravity verdict, mark a stage `Complete`, or prepare, clean up, or restore worktrees; `haiku` unless the user asked for another.
- `fallbackModel`: a Claude model alias (`opus`, `sonnet`, `fable`, `haiku`) other than `buildModel`, since the stages are built on that one; `sonnet` unless `buildModel` is Sonnet. It also writes the stage briefs. The script refuses to start when the two are the same.
- `briefDir`: a folder beside the repo, not inside it: `<repo's parent>/<repo name>.briefs`. It holds the stage briefs, the check logs, `baseline.json`, and `verification-history.json`, so never delete it while the plan is unfinished.
- `progressFile`: where the builder appends one line per step (time, stage, step). Pick a git-ignored path inside the repo that the user can open from the app (for example a `logs/` folder beside the plan that `.gitignore` already covers); with none, leave it out and it goes to `<briefDir>/progress.log`. Tell the user, when the run starts, where it is.
- `scan`: leave it out (scan first), or `'only'`, or `false` (see Gap Scan). Scan the same stages at most twice: after settling the second scan's gaps, start with `false`; the builder's Readiness check still guards each stage.
- With a single stage in `stages`, leave `graph` and `worktreeRoot` out: nothing can run beside it.

Before each stage is built, an agent on `fallbackModel` writes a stage brief to `briefDir`: the Stage Plan row, every acceptance criterion and cited requirement quoted word for word, the project rules that apply, and line ranges for everything else. The builder reads the brief instead of whole design documents; the plan and the documents stay the authority. A brief is reused until a passage it read changes (see Gap Scan).

### Gap Scan

Before building anything, the script writes the briefs of the next `scanAhead` stages (3; each costs over 100k tokens and goes stale when a passage it read changes, so do not raise it without a reason) and each brief agent also lists the gaps a builder could not settle safely: two cited sources that contradict, a decision no source makes, a criterion no evidence could prove, or a prerequisite nothing provides. Each gap names its `owner`: `requirements` (no source says what the system must do, or requirement documents contradict on it; the user decides), `plan_mismatch` (the plan says something different from clear requirements), `plan_order` (the plan's stage order or scope leaves something unbuilt, including a requirement the plan excludes without saying what the stage does instead), or `technical` (how to build written behavior: a missing column or table, or a choice other stages or stored data depend on). A detail with a common practice that is easy to change later is not a gap: the builder chooses it and records it. The test between `requirements` and `technical`: does the user have to say what the system should do? If the behavior is written down and only its storage or mechanism is missing, it is `technical`. If any stage has a gap, the run stops before building, returning `scan` with each stage's gaps, so all of them are settled at once instead of one per stage hours apart. With `scan: 'only'` it always stops there.

Each brief's first line records the commit it was written at and the line ranges it read. `scripts/brief-fresh.mjs` compares those ranges with the changes since, so a brief is written again only when a range it read changed: after the gaps are settled, only the stages whose cited passages changed are rescanned.

The scan judges documents only; the builder's Readiness check, which also reads the code, still runs for every stage and can still stop it.

Each round, the script takes the first remaining stage and adds up to `maxParallel - 1` other remaining stages whose Depends On stages, and the stages producing what they consume, have all passed, and whose Allowed Scope overlaps no stage already in the round (a stage with no Allowed Scope overlaps everything). A stage in `awaiting`, the plan's last stage (integration), or any stage alone in its round runs as before: in the main worktree, building on the commits of the one before it. For each stage, the script:
1. writes the stage brief, then runs `phase-dev-runner` unattended; it skips both for a stage passed in `awaiting`;
2. runs the stage's validation commands and the full test command once (`checks`; a command that fails is run once more, and a test that passes on one of the two runs is an unstable test: a follow-up, unless its failure shows a product defect), then has Codex verify the committed stage through `codex-check.sh`, starting from those logs and running the parts of the validation a contract needs (a test package, one gate, one e2e spec) whenever the logs do not settle it or look doubtful, or the fallbacks when Codex cannot run. Each relay waits through `bg-run.mjs` by asking the run what it is doing: a run that is still working is never `unavailable`; only one that shows no activity (stalled) or passes the hard limit is stopped and handed to the next verifier;
3. on a rejected verdict, runs a repair and verifies again, within the Rejection Count below; the verifier lists every problem in one pass, and each repair fixes the broken rule everywhere the stage applies it. Findings no contract of the stage asks for, and that break no function, are follow-ups: they do not reject the stage, and are listed in the plan's Follow-ups section when it passes;
4. marks the stage `Complete` and commits that status only after a passing verdict;
5. stops at the first stage that does not pass, returning `stoppedAt` and a status per stage.

A round of several stages differs in how they are built and merged:
1. One agent creates a worktree per stage under `worktreeRoot`, on branch `<plan branch>--stage-<id>`, from the plan branch's current commit. If it cannot, the rest of the run is sequential (reported in `notes`).
2. Each stage runs `phase-dev-runner` in Parallel Mode in its own worktree, at the same time.
3. The built stages are merged into the plan's branch one at a time, in plan order. The merging agent resolves conflicts itself: it regenerates lockfiles, keeps both sides of registries and lists, merges code by each stage's spec, then runs the full test command. Two kinds of conflict go to fresh agents that did not build either side:
   - **Interface** (planned in this plan, not external): a negotiator reads the requirements of every stage that produces or consumes it, picks the version that meets them all, applies it to both sides, and merges. A separate checker then judges the result against the requirements; if it rejects it, the negotiator revises once and the checker looks again.
   - **Acceptance behaviour**: an analyst finds the requirement behind each criterion involved and rules: the criterion is wrong (correct it in the Phase Spec, keeping its id, citing the requirement) or the code is wrong (fix it, test first).
   Either may hand the conflict to the other once, when it turns out to be the other kind.
4. Every merge sets the stage to `Awaiting Verification`, adds its rulings to its run record and to the ledger `<plan>-rulings.md` beside the plan, and commits. A merge that does not finish is aborted, and an agent confirms the main worktree is clean; if it is not, no further stage merges and nothing is verified. Merged stages' worktrees and branches are removed; a stage that did not merge keeps its worktree for inspection.
5. Each merged stage is verified on the merged result as above, with its rulings: the verifier also checks that each ruling is supported by the requirement it cites. Its repair checks only its Depends On stages; if the repair finds the fix lies outside the stage, the analyst rules on it as in step 3, and the stage is verified again.
6. When one stage of the round does not build or merge, the others still merge and verify. Verification goes in plan order and stops at the first stage that fails; the merged stages after it stay `Awaiting Verification`. The run then stops at the first stage in plan order that did not pass.

A verdict passes only when the verifier judged every acceptance contract the stage reported exactly once, each is `pass` (or `not_applicable` with evidence), and it reported no problem.

## Rejection Count

Rejected verifications are counted over a stage's whole life, across runs and sessions; a verifier that could not run does not count.
- At the 3rd rejection (`specReviewAt`), an agent that neither built nor verified the stage reads every rejection and says where the fault lies: the spec, a requirement, a verifier going beyond the contract, or the implementation.
- At the 6th (`maxRejections`), the stage stops as `rejected`.
- A corrected spec restarts the count, once per stage. After a `rejected` stop, only the user can allow more attempts. If they give a number, keep the history and run that stage alone with `maxRejections` raised by it; otherwise their decision restarts the count.
- Once the user has allowed more attempts, and the review or the rejections point to a missing shared mechanism, build it before verifying again: run `phase-dev-runner` as a repair run on that stage with the open gaps and the approach, then rerun with the stage in `awaiting`. Add the mechanism to the stage's Produces, so later stages use it.

After every run, write each entry's `history` under its stage id to `<briefDir>/verification-history.json`, and remove a stage that passed. To restart a count, set the entry to `{ rejections: [], reviewed: false, reset: true, open: <the gaps that still hold>, approach: <as returned>, excluded: [], followups: <as returned, plus gaps a correction moved elsewhere> }`. When a run was cut off before returning, rebuild the count from the verdicts in its `journal.jsonl`. Never drop or shorten a history to get more attempts.

## After It Returns

- Check the result yourself against the plan and git log. Do not repeat the workflow's claims unverified.
- If the result has `scan` and `results` is empty, nothing was built. Change no plan status for it. Then:
  1. Check each reported gap against the quoted sources yourself and drop any the sources settle.
  2. Merge gaps that share one root cause across stages (one missing table, one missing way to create records) into a single item listing every stage it affects.
  3. Re-check each gap's owner with the test in Gap Scan; a missing field for written behavior, or a limit with a common practice, is not the user's to decide. `requirements` goes to the user, each with its quotes and the options. Settle the others yourself (see Who settles a gap).
  4. If nothing is left for the user, continue with the run without waiting. Otherwise wait for their decisions, update the documents, and start the run again. Either way only briefs whose cited lines changed are rewritten, and a later stage's brief is checked again when that stage starts.
- If `stoppedAt` is set, handle the status, and tell the user the stage, the reason, and the evidence. Do not start later stages before that stage passes.
  - `rejected`: set the stage to `Failed` in the plan. Show the user how the rejections went and, when there is one, the `review`.
  - `spec_wrong`: the review found the spec at fault. Check each entry of `review.amendments` against its sources yourself. Settle it (see Who settles a gap), restart the count, and rerun without waiting, with the stage in `awaiting`, or built again if the change needs new work.
  - `verifier_unavailable`: Codex, Antigravity, and the fallback Claude agent all failed (their reasons are in the verdict's `problems`). Leave the stage at `Awaiting Verification`. Its work is committed but unverified. Tell the user to fix Codex or Antigravity and rerun; Preflight passes the stage in `awaiting`, so the rerun verifies it first.
  - `verifier_worktree_changed`: the verifier named in the verdict modified the repo during verification. Show its change listing and leave everything as it is: never revert, clean, or commit those changes, and do not run Antigravity's restore. The user decides what happens to them.
  - `verifier_bad_args`: the check was invoked wrongly. Fix the invocation and rerun with the stage in `awaiting`.
  - `mark_failed`: the stage passed verification at `verifiedCommit` but its status update did not commit. Confirm the verdict, then mark it `Complete` and commit that change yourself.
  - `stopped`: the runner, building or repairing, closed the stage as something other than `completed`, or returned nothing (`run` is empty: check git status, then rerun). For a `critical_gap`, settle it (see Who settles a gap), set the status back, and rerun; a stage whose code is already committed goes back to `Awaiting Verification` and is passed in `awaiting`. For `blocked`, `critical_gap`, or `failed`, the plan status and run record say why. For `skipped` (unexpected worktree changes), the status is unchanged and only the run's `summary` says why. In a side-by-side round, the run record was committed on the stage's branch (`worktree` in its entry): bring just that file onto the plan's branch (`git checkout <stage branch> -- <run record path>`), set the stage's status in the plan to match, and commit both.
  - `requirement_conflict`: the requirements do not decide the conflict, or contradict each other, or the spec review (`review`) found a question only the user can settle. Show the user the question and quotes from `detail` and set the stage to `Critical Gap`. With a `review`, the stage's code is committed on the plan's branch: after the decision, rerun it as for `spec_wrong`. Otherwise its branch and worktree stay for inspection, and the rerun builds the stage again once they are removed (see Preflight).
  - `external_interface`: merging the stage would change an external interface beyond the Stage Plan's External Interfaces table. Show the user what would change; their decision goes into that table before a rerun. Set the stage to `Critical Gap`.
  - `interface_disputed`: the negotiated interface was merged, but the checker rejected it twice. Show the user the checker's problems in `detail` and the merge at `mergeCommit`; the stage stays `Awaiting Verification` until they decide.
  - `merge_failed`: the merge could not be resolved, or an agent returned nothing. Inspect `detail`, the git log, and `git status` before anything else, and set the stage to `Failed`.
  - `merge_denied`: the user declined the git guard's prompt for the merge. The stage itself is fine: leave its status as it is, keep its branch, and ask the user whether to approve the merge in a rerun or run that stage again one at a time.
  - `not_merged`: the stage was built, but an earlier merge in its round left the main worktree dirty, so it was not merged. Its status is unchanged; its branch and worktree hold the work.
  - `awaiting_verification`: the stage merged in the same round as the stopped one but was not verified. It stays `Awaiting Verification`; the rerun passes it in `awaiting`, with its `rulings` in `awaitingRulings`.
  - An entry with `dirtyWorktree` means the main worktree was left with a merge in progress or changed files. Show the user that git status, and change nothing until they decide.
- List every entry in `rulings` to the user, grouped by kind, with the requirement each cites: merge resolutions, negotiated interfaces, and acceptance rulings (which criterion was corrected, or which code was fixed). Rulings marked `superseded` were replaced by a later version; list them separately. They are also in `<plan>-rulings.md`.
- List every stage verified by a fallback (its entry's `verifier` is not Codex), with why each verifier before it could not run (`fallbackFrom`), and every stage whose run record says a Codex review gate was done by a fallback or skipped.
- List every stage whose code Claude wrote instead of Antigravity, with the reason from its run record's Code Writer section. For a `missing` model, tell the user to update the Stage Plan's `Code writer` line.
- If `notes` reports worktrees that could not be prepared, show the reason and any `leftover` worktrees; remove those only when the user agrees.
- To continue after the user resolves it, start a new run with the remaining stages. Plan statuses are the source of truth for what is done. Within the same session, `resumeFromRunId` can replay finished agents after a kill or an edit. After a crash or a kill, first check `git status` and that the services the tests need are running. Uncommitted changes inside the interrupted stage's Allowed Scope, made during the run, are that agent's unfinished work: `git stash push -u -m "<stage> interrupted"`, then resume. Any other change is the user's: ask.
- Before the run reaches a stage meant to gather them (for example a UI consistency stage), or the integration stage, read the plan's Follow-ups section: add to that stage's contract those worth doing in this plan. Report the rest to the user at the end.
- If every stage passed, report the integration and regression evidence, and list each stage's verified commit, status commit, and run record. Confirm that `git worktree list` shows no stage worktree left behind.
- When the run needed repairs, stopped, or took far longer than expected, tell the user they can run `/retro` on it to find what to change before the next plan.
- Never push; pushing to a remote is the user's responsibility. Never merge anything yourself: stage branches are merged only by the workflow, and never after a stopped run. The plan's branch is merged once, after every stage passes, and only when the user asks. Do not deploy unless asked.

## Limits

Do not run two plans at once in one worktree. Do not skip verification or the final integration stage to save time. Do not change the verifier order (Codex, Antigravity, a Claude agent on another model), use a fallback while the verifier before it can run, or override a verdict; only the spec review of the Rejection Count may set a reported problem aside. No agent inside a run changes a stage contract: a contract problem stops the run, and you settle it between runs. The one exception is a ruling made while merging side-by-side stages (a negotiated interface, or an acceptance criterion corrected against its requirement): it is recorded with the requirement it cites, the verifier checks it, and the user sees it at the end.
