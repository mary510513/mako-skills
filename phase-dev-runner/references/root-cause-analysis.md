# Root Cause Analysis Gate

Part of phase-dev-runner. Read this whenever a command, validation, dependency, or environment operation fails, before choosing a terminal result.

Perform root-cause analysis before classifying the stage as `Blocked`. Capture reproducible symptom or error evidence; inspect the relevant code, configuration, logs, dependencies, and recent stage changes; test plausible causes; and attempt safe retries or repairs that remain inside the selected stage.

When the cause is not obvious from the error itself (a failing test, wrong behaviour, an intermittent failure), call the Skill tool with "diagnosing-bugs" and investigate as it says. It supplies the method; this file decides what the result means for the stage. A wrong invocation or a missing tool needs no such investigation: fix it and rerun.

Classify the cause as one of:
- **implementation/configuration**: repair and revalidate it within the stage.
- **transient environment/tooling**: retry safely.
- **confirmed manifest external hard gate**: may support `Blocked` (below).
- **manifest product/design ambiguity**: supports `Critical Gap`. Use `Critical Gap` only for ambiguity in the Stage Execution Manifest.

Use `Blocked` only when all of the following are recorded:
- the manifest external hard-gate id;
- evidence of a confirmed external dependency, permission, or service condition;
- the diagnostics and safe remediation attempts already made;
- why the condition cannot be resolved within this stage;
- the exact external action and the responsible party needed.

Do not mark `Blocked` because the cause is unknown, a single command failed, or an external cause is merely suspected. If bounded investigation cannot establish an external blocker and the stage cannot safely be completed, close as `failed` with `insufficient_root_cause_analysis` and preserve the evidence.

Record the analysis in the run record. `references/log-template.md` lists the usual fields when the project has no format of its own.
