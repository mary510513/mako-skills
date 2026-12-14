---
name: phase-dev-spec-planner
description: Create a phase-scoped frontend/backend development specification and implementation plan from a PRD, requirements document, feature brief, and optional database design. Use when the user wants to work on only one requested phase such as MVP, Phase 1, Phase 2, admin module, customer portal, or another named delivery scope, and needs pages, APIs, data mapping, permissions, validation, tasks, acceptance criteria, risks, and open questions without expanding future phases. Also use it to divide a phase into ordered stages when that has not been done. This is the step after the PRD or design document is approved, when the user asks for 開發文件, 開發規格, 實作計畫, 拆階段, or 拆 stage.
---

# Phase Dev Spec Planner

Use this skill as a router for turning PRDs and database designs into development-ready specs and implementation plans for one explicitly requested phase.

A **phase** is a delivery scope the user names: MVP, Phase 1, an admin module. A phase is divided into ordered **stages**, each the unit one `phase-dev-runner` run implements. For each phase this skill writes two documents, both templated in `references/output-template.md`: the **Stage Plan**, the stage list the runners read, and the **Phase Spec**, the feature spec with acceptance criteria and tasks grouped by stage.

## Quick Workflow

1. Identify the target phase. If the source has several phases and the user did not name one, ask before drafting. If the phase is not yet divided into stages, divide it and write the Stage Plan (see Stage Division).
2. Decide whether the phase needs a master plan: when its flows fall into two or more groups that change different business data, split it into sub-plans as `references/master-plan.md` says, show the user the split, and write only the master plan and the next sub-plan. When writing the next sub-plan of an existing master plan, first update the master plan as that reference says.
3. Inspect the PRD, requirements, conversation context, database design, schema files, or codebase artifacts that define the work.
4. Filter source material down to the requested phase, and resolve the state model of every stateful object it touches (see State Models).
5. Load only the relevant references from the routing table.
6. Produce the phase-scoped development specification first.
7. Produce the implementation plan and task breakdown after the specification.
8. Clearly separate confirmed requirements, assumptions, out-of-scope items, risks, and open questions.

## Non-Negotiable Rules

- Stay inside the requested phase.
- Do not expand future phases into detailed specs, APIs, tasks, estimates, or acceptance criteria. The one exception is a state model, which covers the object's whole lifecycle (see State Models).
- Mention future work only as dependencies, extension points, reserved decisions, or open questions that affect the current phase.
- Use project conventions and real artifacts when available.
- If database design is provided, map current-phase features to tables, fields, relationships, constraints, and gaps.
- If database design is missing, infer only what is needed for the current phase and label it as proposed or assumed.

## Stage Division

There is no fixed number of stages. Two rules decide the division:

- **Respect dependencies.** Never place work in a stage if it depends on something only a later stage completes.
- **Slice vertically.** Each stage delivers one narrow behaviour through every layer it needs (schema, backend, frontend, tests), so it can be demonstrated or verified on its own when it is done. Do not make a stage of one layer ("all the tables", then "all the APIs"). Keep each stage small enough for one runner run to implement, validate, and review in a single fresh context; a stage that needs more than a handful of tasks should be split. Put preparatory refactoring that makes the later stages easier first.

**Parallel stages.** When the work splits along an interface (a frontend and a backend, or separate services), plan it interface-first so the two sides can be built at the same time:
- An interface stage comes first: the interface as a file (OpenAPI, shared types, or a JSON Schema), contract tests, a mock built from it, and the thinnest end-to-end path through it, so the interface is proven before anything is built on it. Its Produces column names the interface file.
- Each side then gets its own stage that depends only on the interface stage (and earlier ones), has an Allowed Scope that does not overlap the other side's, and proves itself against the interface: contract tests for the side that provides it, the mock for the side that uses it.
- The integration stage depends on all of them.

Stages run side by side only when their Allowed Scope does not overlap; the checker script warns when it does. Shared files such as lockfiles are the usual overlap: give them to one stage, or to the interface stage. If the two sides' tests need something only one run can use at a time (one database, a fixed port), give each run its own, or make one stage depend on the other.

A wide mechanical change, such as renaming a column used everywhere, cannot land as one working slice. Sequence it instead as expand (add the new form beside the old), migrate (move the callers over in batches, one stage per batch), and contract (remove the old form once nothing uses it).

The last stage is always integration: test the phase's stages together end to end, and confirm that features the plan did not change still work. Its Validation Commands include the project's full test command; no other stage's do, since the full suite runs only before the first stage (the baseline) and in the last. It has acceptance criteria of its own, one per end-to-end flow and one per unchanged feature it re-checks; it does not reuse earlier stages' ids.

Preparatory refactoring, expand-migrate-contract batches, and the integration stage are the only stages that are not vertical slices.

Write the Stage Plan when dividing the phase: a row for every stage with its goal (what can be demonstrated when it is done), dependencies, and status, plus the phase's Global Constraints and External Hard Gates with ids. The Phase Spec then details every stage and completes every row. If the user asks to detail only some stages, the others keep their partial rows and must be detailed before they run: `phased-automation-runner` will not start until every remaining row is complete.

A phase that depends on an earlier phase starts only after that phase is merged. Until then, record "phase [name] merged" as an External Hard Gate of the first stage that needs it.

## State Models

A business object whose state changes what may happen to it (an order, work order, request, inspection, batch) has exactly one state model, shared by every phase.

- **Where it lives:** where the project's documentation rules say; otherwise `docs/state/<object>.md`.
- **If it exists:** read it. The spec refers to its states and rule rows and never redefines them.
- **If it is missing, or does not cover something this phase needs:** call the Skill tool with "state-modeling" for that object and let it save the confirmed model to that file. Model the object's whole lifecycle, not only this phase: a partial machine forces a later phase to change transitions that an earlier stage already completed.
- **If this phase needs the model to change:** revise that file through `state-modeling`. Never start a second model of the same object.
- **From model to phase:** pick the transitions this phase implements. Turn each of their guarded rules and edge-case scenarios into an acceptance criterion with a stable id that cites the rule row, for example `AC-07 (order R3)`. Transitions left to later phases go in Out Of Scope.

`state-modeling` stops after its first part to wait for answers to open questions. Settle those answers before finalizing the spec, like any open question that changes this phase's contract.

## External Interfaces

Anything this phase touches that already exists and is used outside the plan is an external interface: a released API, another repository or service, a mobile app, data already stored. Find them while planning, not during implementation:
- List each in the Stage Plan's External Interfaces table, with who uses it outside the plan.
- State what the plan does to it: `none`, `compatible` (additions only), or `breaking` (removes, renames, retypes, or changes meaning). For a breaking change, also state how its existing users keep working: a new version, a migration, or a transition period.
- Put every breaking change to the user before finalizing, and record their decision in the table. A plan with an undecided breaking change is not finished.

Stages that use an external interface write it as `external: <name>` in Consumes. During implementation, changing an external interface beyond what this table records is a Critical Gap in `phase-dev-runner`: the one case the plan could not foresee.

## Working Rules

- Plan only. Do not change code or schema while producing the spec.
- Read the project's instruction files (such as AGENTS.md or CLAUDE.md) first, and carry their required gates into the acceptance criteria.
- When docs and code disagree, say so. Do not silently pick one.
- If an open question would change this phase's scope or contract, ask before finalizing. Leave open only what does not block this phase.
- Prefer the simplest mechanism that meets the requirement. One that keeps state between a person's actions (a session, a timeout, a lock, a draft) and that the user never asked for is a design choice, even if a design document already describes it: before finalizing, tell the user what it makes people do, step by step, beside the simpler way, and record their decision.
- Omit sections that do not apply and say why in one line.
- Save where the project's documentation rules say; if it has none, ask.

## Routing Table

Always read `references/phase-scoping.md` first for substantial phase work, and `references/master-plan.md` when the phase may need splitting or already has a master plan. For full PRD-to-plan work, read these from `references/` in order: `phase-scoping.md`; `frontend-spec.md` (pages, routes, components, forms, validation states, flows, client state); `backend-spec.md` (APIs, business rules, auth and permissions, validation, errors, jobs, integrations); `data-mapping.md` when database, schema, persistence, or data fields are involved; `implementation-plan.md` (build order, tasks, acceptance, tests, risks); `output-template.md` (Stage Plan, full and compact Phase Spec). For a narrow request, read only the matching file, for example only `data-mapping.md` to check whether a schema supports the phase.

## Inputs To Inspect

Prefer concrete artifacts over inference: the PRD or requirements and the conversation, the phase plan or roadmap, the database design (ERD, schema, migrations, ORM models, seed data, API contracts), the existing frontend and backend code and tests, and the stack's constraints and conventions.

When the phase needs new or changed tables, a schema refactor, an ERD, migration safety, NoSQL modeling, or analytics/event modeling, call the Skill tool with "database-modeling" yourself; do not wait for the user to ask.

## Required Output Shape

For substantial work, include:

1. **Source Context**
2. **Phase Scope**
3. **Frontend Feature Spec**
4. **Backend Feature Spec**
5. **Data And Database Mapping** when relevant
6. **API Contract Draft**
7. **Permissions And Validation**
8. **Implementation Notes**: blocking decisions and parallel work
9. **Stages**: per stage, the spec parts it implements, its tasks, and its acceptance criteria, with its Stage Plan row completed. Acceptance criteria live only here, never in a separate phase-level list.
10. **Testing Strategy**
11. **Risks, Dependencies, And Open Questions**

Use the compact version from `references/output-template.md` for small phases or quick drafts.

## Quality Checklist

Before finalizing, run `node scripts/check-stage-plan.mjs <stage-plan.md>` (in this skill's folder) on the Stage Plan and fix every ERROR it reports; it checks ids, dependencies, Spec links, acceptance ids, hard gates, and interfaces. Then verify:

- The target phase is named.
- No future phase is expanded into detailed implementation work.
- Every frontend item maps to a user flow or requirement.
- Every backend item maps to a frontend need, data operation, integration, or business rule.
- Database mapping is explicit when schema/design is available.
- Assumptions and open questions are separated from confirmed requirements.
- Tasks are actionable and ordered by dependency.
- Each stage is a vertical slice with a demonstrable goal, except the stage kinds Stage Division names, and every name a stage consumes is produced by an earlier stage with the same name and shape.
- Every detailed stage's Stage Plan row is complete, links to its Phase Spec section, and lists every applicable Global Constraint id in its Acceptance IDs.
- Acceptance criteria are observable and testable. A criterion that relies on a guideline document names the exact sections that apply to that stage. Never leave a whole guideline as an implied criterion ("styles follow X"): put the clauses that protect data and operations in a Global Constraint, and give the rest (contrast, spacing, focus, full display matrix) to one later stage with its own criteria. A stage with a user interface has criteria for that interface.
- Every stateful object in this phase has one saved state model, and the acceptance criteria cite its rule rows.
