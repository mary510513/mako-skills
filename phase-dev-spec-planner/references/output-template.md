# Output Templates

This skill writes two documents per phase:

- **Stage Plan**: the phase's ordered stage list, one row per stage. It is the document `phase-dev-runner` and `phased-automation-runner` are given, and the only place stage order, status, and each stage's contract live.
- **Phase Spec**: the phase's feature spec, with acceptance criteria and tasks grouped by stage. Each stage's section is the "dedicated section" its Stage Plan row links to.

## Stage Plan

```markdown
# [Phase Name] Stage Plan

Phase Spec: [path]
Master plan: [path]
Code writer: antigravity
Reviewer: codex

## Global Constraints
| ID | Constraint (exact value copied from the source) |
|---|---|

## External Hard Gates
| ID | Condition outside the code | Who resolves it |
|---|---|---|

## External Interfaces
| Interface | Used by outside this plan | Change in this plan | Decision |
|---|---|---|---|

## Stages
| Stage | Status | Goal (what can be demonstrated) | Depends On | Spec | Allowed Scope (files/modules when known) | Exclusions | Consumes | Produces | Acceptance IDs | Hard Gates | Validation Commands |
|---|---|---|---|---|---|---|---|---|---|---|---|
```

Master plan: only in a sub-plan of a master plan (see `master-plan.md`); leave the line out otherwise.

Code writer: who writes the stages' code. `antigravity` (the default, also when the line is missing): Claude writes the tests and directs Antigravity to write the code (see `phase-dev-runner`'s `references/antigravity-coding.md`). Write `claude` only when the user says not to use Antigravity. Other models than the defaults can be named: `antigravity; review: <model id>; code: <model id>`.

Reviewer: who reviews the plan and the diff and independently verifies each stage. `codex` (the default, also when the line is missing): Codex, falling back to Antigravity and then to a Claude agent on another model when one cannot run. Write `claude` only when the user says Codex and Antigravity cannot be used (for example both out of quota): every review and verification then goes straight to a Claude agent on a different model from the one that builds the stages, and neither Codex nor Antigravity is tried. Pair it with `Code writer: claude` when Antigravity cannot write code either.

External Interfaces table (rules in SKILL.md): one row per existing interface the plan touches, named exactly as stages write it after `external:` in Consumes. Change is `none`, `compatible`, or `breaking: <how existing users keep working>`. Decision holds the user's decision and its date; it may be empty only for `none` and `compatible`.

Rules for the Stages table:
- Write a pipe inside a cell as `\|` (for example `Order \| null`); a bare one starts a new column.
- Rows are in dependency order; that order is the build order. The last stage is integration and regression.
- Stage, Status, Goal, and Depends On are filled when the phase is divided. Every other column must be filled before the stage runs.
- Spec: the Phase Spec path and the stage id, written as `<path> § Stage <id>` (not a heading anchor, which breaks when the goal text changes). The runner reads that section for the assertions behind the Acceptance IDs and for the spec parts the stage implements.
- Allowed Scope: paths or globs separated by `;` (for example `backend/**; shared/api.yaml`), so the checker can tell whether two stages touch the same files.
- Consumes / Produces: exact names and shapes (signatures, endpoints, tables and columns, events), separated by `;`. Something that already exists before this phase is written `external: <name>`. Write `none` for an empty Depends On, Consumes, Produces, or Hard Gates cell.
- Check the plan with `node ~/.claude/skills/phase-dev-spec-planner/scripts/check-stage-plan.mjs <stage-plan.md>`; add `--for-run` before a run, which also requires every stage not yet `Complete` to have a complete row.
- Acceptance IDs: the stage's own criteria, plus every Global Constraint id that applies to it. The row is the only record of which constraints and hard gates apply to a stage.

## Phase Spec

Use this for substantial phases unless the user requests another format.

```markdown
# [Phase Name] Development Spec

## Source Context
- PRD / requirements:
- Stage Plan:
- Database design:
- State models:
- Codebase / stack:
- Target phase:
- Assumptions:

## Phase Scope
### Goal
### In Scope
### Out Of Scope
### Dependencies And Reserved Future Considerations
### Open Questions

## Frontend Feature Spec
### Pages / Routes / Views
| Page/View | Purpose | Roles | Primary Actions | Data/API Needs |
|---|---|---|---|---|

### Components
| Component | Used In | Purpose | States |
|---|---|---|---|

### User Flows And States
### Forms And Validation
### Client State And Data Fetching

## Backend Feature Spec
### Capabilities
| Capability | User Flow | Trigger | Business Result |
|---|---|---|---|

### API / Service Contract Draft
| API/Method | Purpose | Auth | Input | Output | Errors | Data |
|---|---|---|---|---|---|---|

### Business Rules
### Permissions
### Error Handling
### Jobs And Integrations

## Data And Database Mapping
### Entities
| Entity | Requirement | Existing/Proposed | Lifecycle (state model file, if stateful) |
|---|---|---|---|

### Tables / Fields
| Table/Model | Fields Used Or Proposed | Related Features | Notes |
|---|---|---|---|

### Relationships, Constraints, And Indexes
### Data Lifecycle
### Schema Gaps

## Permissions And Validation
| Role | Action | Allowed? | Conditions |
|---|---|---|---|

## Implementation Notes
### Blocking Decisions
### Parallel Work
<!-- advisory notes only; which stages can run at the same time follows from the Stage Plan's Depends On, Consumes/Produces, and Allowed Scope columns -->

## Stages
### Stage [id]: [goal]
<!-- One section per stage, in Stage Plan order; the Stage Plan row's Spec column points here.
     Implements: the parts of this spec the stage builds, by name: pages, API rows, business rules, data mapping rows, state-model rule rows.
       The runner treats only what is named here as binding for the stage; the rest of the spec is background to it.
     Tasks: in build order, each with purpose, main files/modules if known, the layer it touches, its done signal, and its test.
     Acceptance criteria: the stage's own criteria with stable ids, as listed in its Stage Plan row. -->

## Testing Strategy
## Risks, Dependencies, And Open Questions
```

### Compact Alternative

Use a compact version for small phases:

```markdown
# [Phase Name] Dev Plan

## Scope
## Frontend
## Backend
## Data Mapping
## Stages
### Stage [id]: [goal]
<!-- implements, tasks, and acceptance criteria with stable ids -->
## Open Questions
```
