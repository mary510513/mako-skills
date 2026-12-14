# Codex Cross-Review

Part of phase-dev-runner. Read this before checking Codex availability (workflow step 4); it also covers Gate A and Gate B.

## Running a check

Run every Codex check through `scripts/codex-check.sh` (in the skill folder). It runs `codex exec` non-interactively, returns JSON matching `references/codex-review.schema.json`, and fails if Codex changed the worktree:

```bash
prompt=$(mktemp)   # write the prompt here, never inside the repo
bash ~/.claude/skills/phase-dev-runner/scripts/codex-check.sh auto "$REPO" \
  ~/.claude/skills/phase-dev-runner/references/codex-review.schema.json "$prompt"
```

**Use `auto` mode.** It runs `codex exec --approve-for-me`: when Codex needs a command its sandbox cannot run, the request goes to Codex's automatic reviewer (guardian), the same way the Codex desktop app works. So Codex runs git, tests, and builds itself and decides what to inspect. (On Windows, `read-only` mode usually cannot start any process; use it only if the user asks.)

Every prompt contains:
- the source document path, stage id, and the Stage Execution Manifest, with the full text of each acceptance contract;
- what to review (see each gate);
- this instruction: "Read the project's instruction files (AGENTS.md, CLAUDE.md) and the relevant code yourself. Run whatever git, test, or build commands you need, using the project's own toolchain (for example `uv run`, not bare `python`). Do not modify, create, or delete any file in the repo, and do not commit. If you cannot get evidence for a contract, report that as an issue instead of assuming it passes. Report only issues tied to the manifest or to a concrete defect."

Do not tell Codex what you expect it to conclude, but do tell it this: a command that fails only because of its sandbox (access denied to a named pipe, a path, or a process it starts, as pwsh or node can hit) is not a test result and not missing evidence; it should ask for approval to run it outside the sandbox and run it again. A check may take many minutes: start it with `bg-run.mjs` and wait as `antigravity-coding.md` shows (`node ~/.claude/skills/phase-dev-runner/scripts/bg-run.mjs start --dir <new mktemp -d folder> -- bash ~/.claude/skills/phase-dev-runner/scripts/codex-check.sh ...`); its activity log shows what Codex is doing, and its output and exit code are in that folder. The script prints the JSON result on exit 0, or a short reason and the last 20 lines of Codex's log otherwise; read it once.

## Availability and fallbacks

**`Reviewer: claude`.** When the Stage Plan has this line (the user said Codex and Antigravity cannot be used, for example both out of quota), skip `codex login status` and every Codex and Antigravity check. Each gate goes straight to a fresh subagent on a different Claude model from yours (the Agent tool's `model`), attended or unattended, given the same prompt Codex would get, recording `git status --porcelain=v1 -uall` before and after. If the subagent cannot start or fails, continue without that gate's review and record it, as in step 2 below. The run record names the subagent's model as the gate's reviewer and says it was the plan's choice, not a fallback.

Otherwise:

Check `codex login status` before marking the stage `In Progress`. If a check fails (exit 3), retry once. Codex is unavailable when it is not logged in or a check fails twice; then each remaining gate of this run goes to the first of these that works:

1. **Antigravity**, unless the Stage Plan says `Code writer: claude` or the user said not to use it. Run `node ~/.claude/skills/phase-dev-runner/scripts/agy-run.mjs verify --cwd "$REPO" --brief <file> --schema ~/.claude/skills/phase-dev-runner/references/codex-review.schema.json`, with the brief (the prompt Codex would get, at most 24,000 characters) written outside the repo, and for Gate B one `--allow "<command>"` per validation command and the full test command, exactly as written. It may run only those and read-only git, and may write no file. A failure (exit 3) twice, or once with `denied` not empty, moves on to the next step.
2. **Attended:** tell the user and ask whether to run the gate without review (record their answer).
   **Unattended:** if you can start a subagent, start a fresh one on a different Claude model from yours (the Agent tool's `model`), give it the same prompt Codex would get, and have it record `git status --porcelain=v1 -uall` before and after. If you cannot start one, or it fails, continue without this gate's review and record that; the coordinator's independent verification still checks the stage.

Every gate's run record says which reviewer did it. Exit 4, a non-empty `changed` from Antigravity, or a changed `git status` from the subagent means the reviewer changed the worktree: stop, list the changes, and close as `failed`; never silently revert them, and do not run Antigravity's restore. Findings from a fallback reviewer are handled exactly like Codex's.

## Handling findings

For each issue, either fix it within the manifest or dismiss it with evidence. Record every issue and its handling in the run record. Each gate gets at most one re-review after fixes.
- `low` / `medium`: Claude decides.
- `high` that Claude agrees with: fix, revalidate, re-review.
- `high` that Claude disputes, or still open after the re-review: attended, show the user both positions and ask; unattended, close as `critical_gap` (Gate A) or `failed` with `codex_review_unresolved` (Gate B).

## Gate A: Plan Review

After the Implementation Direction Check and before editing any file. Send Codex the development plan and the chosen implementation direction, naming the files it expects to change. Ask it to read the relevant code and check: whether the plan covers every acceptance contract, stays within allowed scope and files, fits the existing architecture, and misses an obvious risk or a cheaper path.

## Gate B: Diff Review

Not in a coordinator run: its independent verification reviews the diff. Otherwise, after all validation passes and before staging the commit. Tell Codex the changes are uncommitted, and list the validation commands Claude ran with their pass/fail result, including, in the plan's last stage, the full-suite run and the plan's baseline failures. Ask it to inspect the diff and new files itself, rerun whatever validation it judges necessary, and review the changes against the manifest: defects, missed or weakly tested contracts, changes outside allowed scope, and regressions to existing behaviour. If fixes change code, rerun the affected validation before the re-review.
