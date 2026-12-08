# Phase Scoping

Use this reference to keep development specs limited to one requested phase.

## Phase Resolution

Before drafting, identify:

- Target phase name, such as MVP, Phase 1, Phase 2, admin module, customer portal, billing phase, or another named slice.
- Phase goal.
- User roles included in this phase.
- User flows included in this phase.
- Capabilities explicitly excluded from this phase.
- Dependencies from earlier phases.
- Future-phase items that affect current technical choices.

## Filtering Rules

When the source PRD contains multiple phases:

- Extract only requirements assigned to the requested phase.
- Include shared foundations only when they are required to deliver the requested phase.
- Treat future-phase features as out of scope.

## Scope Output

Summarize scope with:

1. **Goal**: What this phase must make possible.
2. **In Scope**: Capabilities to implement now.
3. **Out Of Scope**: Capabilities deferred or deliberately excluded.
4. **Inputs Used**: PRD, database design, codebase files, decisions, or assumptions.
5. **Assumptions**: Decisions made because source material is incomplete.
6. **Open Questions**: Questions that materially affect this phase.

## Future-Phase Handling

Use restrained language for future work:

- "Reserve support for..."
- "Do not implement in this phase."
- "Current implementation should not block..."
- "Schema/API should leave room for..."
- "This depends on a future decision and should remain an open question."
