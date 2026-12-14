# Implementation Plan

Use this reference when turning the current-phase specification into a build plan, task breakdown, acceptance criteria, and testing strategy.

## Build Order

Settle blocking product or technical decisions first; until answered they are open questions, not build steps. Then order the stages by dependency, one vertical slice at a time (see Stage Division in SKILL.md):

1. Preparatory refactoring that makes the later slices easier.
2. Vertical slices: each delivers one behaviour through every layer it needs (schema, backend, frontend, tests) and can be demonstrated on its own. Start with the thinnest slice that proves the path works end to end, then widen.
3. Integration and regression, last.

Data migrations, release, and documentation tasks belong to the slice whose behaviour needs them. The exception is a wide mechanical change, which gets its own expand, migrate, and contract stages (SKILL.md). Within a stage, order tasks by dependency. Which stages can run at the same time follows from their Depends On, Consumes/Produces, and Allowed Scope columns.

## Task Breakdown

Write actionable tasks. Each task should include:

- Purpose.
- Main files/modules if known.
- Dependencies.
- Acceptance criteria or done signal.
- Test expectation.

List a stage's tasks in the order they are built, each naming the layer it touches (database, backend, frontend, tests). A stage is never one layer on its own.

## Acceptance Criteria

Give each criterion a stable id so validation can report on it individually.

Use observable criteria:

- Primary happy paths.
- Required alternate paths.
- Validation failures.
- Permission failures.
- Data persistence and retrieval.
- Error states.
- Audit/history behavior when relevant.

Avoid vague criteria such as "works correctly" unless followed by concrete behavior.

## Executable Stages

Every stage has a row in the Stage Plan (`output-template.md`). `phase-dev-runner` builds its Stage Execution Manifest from that row and the Phase Spec section its Spec column links to, and adds nothing the row does not name, so fill every column before a stage runs:

- A stable id and a status.
- The goal: what can be demonstrated when the stage is done.
- Dependencies on earlier stages.
- Allowed scope (with files or modules when known) and explicit exclusions.
- What it implements: in the stage's Phase Spec section, the spec parts it builds by name (pages, API rows, business rules, data mapping rows, state-model rule rows). The runner treats the rest of the spec as background for this stage.
- Interfaces: what the stage consumes from earlier stages and what it produces for later ones, by exact name (function or method signatures, endpoints, tables and columns, events). A stage's implementer sees only its own stage; this is how it learns the names its neighbours use. A produced interface that later stages rely on gets an acceptance criterion, so a mismatch fails the stage.
- Acceptance ids: the stage's own criteria plus every applicable Global Constraint id.
- External hard-gate ids, from the Stage Plan's External Hard Gates table: conditions outside the code (a service account, a vendor API, a data handoff) without which the stage cannot finish.
- Validation commands: the project's real commands. If you cannot find them, ask; a stage cannot run without them. A stage lists the tests of the parts it changes and of the parts that use them, never the project's full test command: the full suite runs only before the plan's first stage (its baseline) and in its last stage, which lists it.

Before finalizing, check the interfaces across stages: every name a stage consumes is produced by an earlier stage with the same name and shape.

## Global Constraints

The Stage Plan's Global Constraints table lists, one line each with an id, the requirements that bind many stages: version floors, dependency limits, naming and copy rules, platform or browser support, performance or security limits. Copy exact values from the source. A constraint is checked only where a stage row lists its id, so add each applicable id to every stage's Acceptance IDs.

## Modules And Test Scope

Look for opportunities to extract deep modules: a lot of functionality behind a simple, stable interface that can be tested in isolation.

Check with the user that the module split matches their expectations, and which modules they want tests written for. Good tests check external behavior, not implementation details.

## Testing Strategy

Recommend tests according to risk:

- Unit tests for business rules, validation, and pure transformation logic.
- Integration/API tests for permissions, persistence, and contracts.
- UI/component tests for forms, state transitions, and key interactions.
- End-to-end tests for critical user flows.
- Manual QA for visual review, permission matrix checks, and low-frequency edge cases.

## Risks And Dependencies

Include:

- Product decisions that could change implementation.
- Schema gaps.
- Permission ambiguity.
- External service uncertainty.
- Data migration risk.
- Future-phase dependencies that may affect current architecture.
