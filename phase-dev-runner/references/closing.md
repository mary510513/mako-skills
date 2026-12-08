# Run Record and Version Control

Part of phase-dev-runner. Read this at workflow step 4, before any edit: it covers where the run record goes and how the run commits.

## Run Record

Every run that changed a stage status must leave a committed record, so the work can be traced later. It must state what was done, how it was validated, and the result. The project's documentation rules decide its format and location, never whether it exists. If the project has none, use `references/log-template.md` beside the source document. A run that started nothing needs no record.

## Version Control

Invoking phase-dev-runner authorizes commits under these rules:

- When a stage closes as `completed`, commit its scoped changes, status update, and run record in exactly one commit, without waiting to be told.
- A repair after a rejected verification adds one commit and updates the run record.
- One plan uses one branch, and every stage commits to it. Before the first stage, if on the default branch or a branch the user owns, create a branch for the plan. Later stages continue on that branch; never open a branch per stage yourself.
- Never merge the plan's branch anywhere, or anything into it. Merging the plan's branch happens only after the whole plan or feature is complete, and only when the user asks.
- In Parallel Mode, the coordinator made the stage's branch and worktree: commit there, leave the stage status unchanged, and commit only the scoped changes and the run record (the run record alone for `blocked`, `critical_gap`, or `failed`). The coordinator merges the branch into the plan's branch and records the status; the Closing Gate's status requirement is met by the terminal result in the run record.
- Never push. Pushing to a remote is the user's responsibility.
- Stage only files changed by this run. Do not stage unrelated dirty files.
- If the run closes as `blocked`, `critical_gap`, or `failed`, do not commit partial code. Commit only the status update and run record.
- Do not leave a run record or status update uncommitted.
- If a commit fails, record `version_control_failed` and do not claim the stage is complete.

Follow the project's commit message convention. If it has none, use:

```text
chore(stage): run [stage_id] from [source_doc_stem]
chore(stage): mark [stage_id] blocked from [source_doc_stem]
```
