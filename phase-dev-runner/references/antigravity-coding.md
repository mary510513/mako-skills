# Writing Code with Antigravity

Part of phase-dev-runner, read at workflow step 10.

Only the writing of the stage's code goes to Antigravity; Claude still does everything else the workflow says, including the tests. As code writer, Antigravity reads requirements, reviews tests, and edits code; it never decides acceptance of its own code, never edits tests, and never runs commands.

Antigravity failing (not installed, a model gone, quota, stopped as stalled, a bad result) is a fallback, not a stage failure: you write the rest of the code yourself and record why. A failed `review` is not a failed code writer: retry it once, and if it fails again, record that, rule on the tests yourself, and still run `code`. Only a failed `code` call, `check`, or `quota` true moves the writing to you. It needs no root-cause analysis and never decides the terminal result.

## Models

Two roles, two models (verification, when Antigravity stands in for Codex, uses `gemini-4-carbon-high`):

| Role | Default | What it does |
| --- | --- | --- |
| review | `gemini-4-carbon-medium` | reads the tests against the requirements before any code is written, read-only |
| code | `gemini-4-neon-high` | writes the code until the tests pass |

The Stage Plan's `Code writer` line may name other models: `Code writer: antigravity; review: <model id>; code: <model id>`.

When a `review` or `code` call runs out of quota on its model, the wrapper runs it once more by itself on `claude-sonnet-5-5-high`, which Antigravity bills to a separate quota, and the result carries `fallbackFrom` with the first model and its error. Record in the run record which model did the work. `--fallback-model <id>` picks another, `--fallback-model none` turns this off. Only when the fallback also fails with `quota` true do you stop calling Antigravity for this run. `verify` has no fallback model. Antigravity runs no command in `review` or `code`: commands are denied in its settings, and it reads files with its own tools.

At Readiness (step 8), or at step 10 in a repair run, run `node ~/.claude/skills/phase-dev-runner/scripts/agy-run.mjs check --review-model <id> --code-model <id>`. If it fails, record its `error` or `missing` models in the run record and write the code yourself. A `missing` model means Google renamed or retired it: tell the user in your result so they can update the `Code writer` line.

## The Wrapper

Every call goes through `scripts/agy-run.mjs`, never `agy` directly. It runs `review` read-only (`--mode plan`) and `code` with `--mode accept-edits`, which edits files inside `--cwd` only. It never passes a permission-bypass flag, and you must not either. Headless Antigravity soft-denies shell commands and notes it on stderr; the wrapper returns those lines as `stderr`.

```bash
node ~/.claude/skills/phase-dev-runner/scripts/agy-run.mjs review  --cwd <worktree> --brief <file> [--model <id>]
node ~/.claude/skills/phase-dev-runner/scripts/agy-run.mjs code    --cwd <worktree> --brief <file> [--model <id>] [--conversation <id>]
node ~/.claude/skills/phase-dev-runner/scripts/agy-run.mjs restore --cwd <worktree> --snapshot <dir> [--file <path> ...]
```

- `--cwd` is the worktree the stage runs in (in Parallel Mode, the given worktree). Write each brief to a new file from `mktemp`, outside the repo, and delete the briefs when the stage closes.
- Run every `review` and `code` call through `bg-run.mjs`, and touch nothing in the worktree until it finishes. A call can take a long time; the wrapper stops it only when Antigravity shows no activity for 20 minutes (`--stall`), or at the hard limit (`--timeout`: `review` 3600 s, `code` and `verify` 5400 s). Start it, then ask it what it is doing:

  ```bash
  d=$(mktemp -d)/run   # note the path; reuse it below
  node ~/.claude/skills/phase-dev-runner/scripts/bg-run.mjs start --dir "$d" -- node ~/.claude/skills/phase-dev-runner/scripts/agy-run.mjs code --cwd <worktree> --brief <file>

  # each wait, one Bash call with timeout 600000; repeat while state is "running":
  node ~/.claude/skills/phase-dev-runner/scripts/bg-run.mjs status --dir "$d" --stall 25
  ```

  `status` answers `{ state, exit, minutes, idle_minutes, last }`, where `last` is what Antigravity is doing now. `running` means it is working: call `status` again, however long it takes. `stalled` or `overtime`: run `node ~/.claude/skills/phase-dev-runner/scripts/bg-run.mjs stop --dir "$d"` and treat it as an exit 3. `finished`: `exit` is the wrapper's exit code and its JSON is in `$d/stdout`; read it once.
- Before each call the wrapper saves every file that differs from HEAD, including your own uncommitted tests, to a snapshot Antigravity cannot reach. Every result, success or failure, lists in `changed` each file the call touched, and gives `snapshot` when there is one. `restore` puts the files you name back as they were before that call and deletes the snapshot; call it with no `--file` to just delete it.
- Exit 0 returns `result` and `conversation_id`. Exit 3 means Antigravity failed (`error`; `quota` true means do not call it again in this run): check `changed` as in step 5; after a failed `code` call write the code yourself, after a failed `review` follow the retry rule at the top. Exit 2 means the call was wrong: fix it once, then fall back.

## Procedure

1. **Tests first.** Write a test for every acceptance contract a test can prove, following the project's test patterns. Run them and record that they fail for the right reason. Commit nothing yet.
2. **Review brief.** Say that the reader reviews tests and writes nothing. Name the stage's Phase Spec section, its Stage Plan row (Allowed Scope, Consumes, Produces), the test files, and the requirement text the spec cites, quoted with its source. Ask for concerns of four kinds: a test that contradicts the spec (`contradicts_spec`), an acceptance criterion with no test (`missing_test`), a test that cannot pass with the interface the spec gives (`infeasible`), or spec text too unclear to test (`unclear`); each quotes the spec in `cites`. Run `review`.
3. **Rule on each concern** from the requirement text, never from convenience:
   - the test is wrong, or a test is missing: fix or add the test;
   - the test is right: keep it, and write why in the code brief;
   - the requirement itself conflicts or is silent: this is a gap in the manifest; handle it as the workflow says for `critical_gap`. The tests you wrote are partial work: list them in the run record, then remove them so the worktree is clean.
   Record every concern and ruling in the run record. Make one `review` call; after it your rulings stand. If you changed tests, do not review them again: the coordinator's verification or Gate B reads them.
4. **Code brief.** Say that the reader only writes code: only inside Allowed Scope; never edits tests, the Phase Spec, the Stage Plan, or the run record; runs no shell command; writes the simplest code that meets the spec, following the patterns of the surrounding code, with no machinery the spec does not ask for. Name the same spec section, row, requirement quotes, and tests, the test command you will run, your direction decisions from step 8, and your rulings from step 3. Tell it to report a test that still looks wrong as a concern instead of changing it, and to set `done` when every test should pass. Run `code`.
5. **Check every call's `changed`**, after `review` too and whatever the exit code. Restore with `restore` every listed file that is a test, the Phase Spec, the Stage Plan, the run record, or outside Allowed Scope, and record it; then run `restore` with no `--file` if a snapshot is left. Record `stderr` notices. Rule on new concerns as in step 3. Then run the stage's tests.
6. **Fix rounds.** If tests fail, write a brief with the failing output and any new rulings, and run `code` again with `--conversation <the id it returned>`. Make at most two such fix calls. After that, or if a call changes files it must not a second time, finish the code yourself and record that you took over and why.
7. **Review the diff yourself** against the spec before step 11: scope, simplicity, and whether the code meets each criterion rather than only its test. Then continue the workflow at step 11.

In a repair run, step 1 is the test that reproduces each named problem, and step 2 reviews only the new tests.

## Run Record

Add a `Code Writer` section: the models used, each review round's concerns and your rulings, each code and fix round with its files changed, files you restored, `stderr` notices, and whether and why you took over.
