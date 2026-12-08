---
name: retro
description: Look back on finished development work (a stage, a whole plan run, or a session) and propose changes to the environment, such as automated checks, project instructions, or skills, so the same problems do not recur.
disable-model-invocation: true
---

# Retro

Look back on development work that has finished, find the problems that keep recurring, and propose changes to the **environment** the agent works in, not to the product code: automated checks, the project's instruction files, and the skills themselves.

Propose only. Apply a change only after the user approves it.

Reply in the user's language.

## 1. Fix the scope

Decide what to look back on, in this order:
1. What the user named: a plan document, a stage, a session, or a date range.
2. Otherwise, the current session, together with the run records of every stage it touched.
3. If neither gives you any finished work, ask.

State the scope in one line before reading anything else.

## 2. Gather the evidence

Read what the work left behind; do not rely on your memory of the session.
- **Run records** of the stages in scope (where the project's documentation rules keep them, otherwise beside the plan): the terminal result, the acceptance matrix, the Codex Gate A and Gate B tables, readiness gaps and `readiness_patch` entries, root-cause analyses, and advisory observations.
- **The Stage Plan**: statuses, and which stages needed a repair run or ended `blocked`, `critical_gap`, or `failed`.
- **Git history** of the plan's branch: repair commits, reverts, and commits that touch the same files again and again.
- **Session transcripts**, when the run records do not explain what happened. They live under `~/.claude/projects/<project>/`, one JSONL file per session, with subagents in a `subagents/` folder beside it. One line can be very large: search them for the event you need (`grep -n` for a stage id, a command, an error message) and read only the lines around it, never a whole file.
- The project's instruction files (`CLAUDE.md`, `AGENTS.md`) and the skills involved, so you can tell whether a rule already existed and was ignored, or was missing.

## 3. Find the recurring problems

Look for patterns, not one-off incidents. Good places to look:
- **Codex findings of the same kind** across stages or gates (for example, error handling missed again and again).
- **Stages that did not complete**: what the `critical_gap` or `blocked` reasons have in common. A missing interface or an ambiguous contract usually points back at planning.
- **Readiness patches**: work the plan should have scheduled but did not.
- **Wrong invocations**: the wrong Python, a missing environment variable, a test command that times out.
- **Repeated or wasted work**: the same file read or the same command rerun many times, long loops, tasks redone after a context reset.
- **Skill rules that were skipped or misread**, and steps the agent had to improvise because no rule covered them.
- **Missing information**: logs, documentation, or access the agent needed and did not have.

Every candidate must point at evidence: a run record row, a commit, or a transcript line. Drop any candidate you cannot point at. Generic advice ("write more tests", "be careful with errors") is not a finding.

## 4. Choose the remedy

For each finding, pick the cheapest remedy that would have prevented it:

| The problem is | Remedy |
| --- | --- |
| Mechanical: a fixed pattern, a forbidden call, a file in the wrong place, a wrong command | An automated check: a lint rule, a test, a pre-commit hook, a CI step, or a check script. Prefer this whenever possible. |
| A judgement call specific to this project | A line in the project's `CLAUDE.md` or `AGENTS.md`, or in the coding standards Codex reviews against. Keep it short. |
| A gap or flaw in the process itself | An edit to a named skill and section. |
| A one-off with no pattern | No change. Say so; not every problem needs a rule. |

Prefer a project-level change over a skill change when the problem belongs to one project. Prefer removing or clarifying an existing rule over adding a new one when the rule existed and was misread.

## 5. Report

Rank the findings by how much they cost (rework, time, risk of shipping a defect) times how often they happened, worst first. For each:
- **Problem**: what kept happening, in one or two sentences.
- **Evidence**: where it happened, with file and line, run record, or commit.
- **Change**: the exact file and the change to make, shown as the new wording or a short diff.
- **Effect**: what it prevents next time, and what it costs to add.

End with the findings you considered and dropped, one line each with the reason, so the user can overrule you.

Then ask which changes to apply. Apply and verify each approved one (run the new check and show it failing on the old problem where possible, or, for a skill edit, run `~/.claude/skill-tests/check-skills.ps1` and that skill's tests if it has any), and report what changed.
