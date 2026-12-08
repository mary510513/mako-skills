# Modeling Rules

## Categories

| Category | What it is | Examples |
|---|---|---|
| State | A control state of the subject, kept only with evidence (Q4) | shipped, cancelled, approved |
| Event | Something that happens and may cause a transition or a decision; has a trigger (person, system, external system, time) | submit, start, approve, timeout |
| Guard | A condition checked at the moment an event arrives, on facts or on another object's state, that decides whether the event is allowed and which branch it takes | "materials recorded", "amount within approver's limit", "first-article inspection passed" |
| Recorded fact / attribute | Data kept for reference, display or as a guard's input | IDs, remarks, operator, start and end times of a step, quantities |
| Derived display status | Computed from facts for people to see; controls nothing | "setting up" (a setup record with a start and no end), "overdue" |
| Business consequence | What happens in business terms when a transition fires | notify QA, freeze the batch, move quantities to on-hold |
| Another dimension or object | Belongs to a different object, or to a different dimension of the same object | payment versus shipment, customer credit, equipment availability |

Rules of thumb:

- A guard is a check at an instant. A state is a phase that changes how the object reacts to events while it lasts.
- A display status may look like a state on a board. If nothing is allowed or refused because of it, it is a display status.
- Recording that a step happened (who, when, how long) never needs a state by itself.

## Optional steps versus branch outcomes

"Only some cases go through it" alone does not decide anything:

- **Optional step**: the flow still makes sense when the step is skipped (materials check, setup, an inspection some customers do not use). Model it as a recorded fact. If some configurations must block on it, add a configurable guard on the event it blocks.
- **Branch outcome**: the object ends up somewhere else and reacts differently afterwards (cancelled, rejected, payment failed). It is a state.

## Choosing how to represent a separate dimension

| Representation | Use when |
|---|---|
| Attribute plus guards | The dimension has a simple life with no transition rules of its own |
| Parallel region of the same object | The same object has several coordinated dimensions, each with its own transitions, that belong to one lifecycle |
| Separate machine | The dimension has its own lifecycle, events and responsibility, often its own identity (a payment transaction, a shipment, an inspection round) |

Decide using object boundaries, ownership of the events, and how independent the transition rules are. Never multiply two dimensions into one flat set of states.

## Q4 in practice

Almost any state can be rewritten as timestamps plus guards (`paid_at`, `shipped_at`). So the question is never "can it be replaced?" but "which model expresses the stated rules completely with less repetition?"

Evidence that justifies a state (each needs a `stated` or `inferred` source):

- A rule must hold for the whole phase and affects several events, for example "after approval the request cannot be edited, can be revoked only through a revocation flow, and unlocks fulfilment". Keeping it in one state is less repetitive than guarding each event.
- The same guard combination ("has A, not B, not C") would appear in several events, and it is not already defined once and reused.
- A lifecycle transition the requirements name (revoke, reopen, resume) has no clean source or target without the state.

When removing or demoting an existing state, answer the same question in reverse: which stated rule now depends on guards, and are those guards complete and not repeated?

Links between machines (push, read, aggregate) are defined in SKILL.md, Step 4.
