# Anti-patterns

Each entry: what it looks like, why it hurts, what to do instead.

## Over-modeling

- **Optional step drawn as a mandatory state.** "Awaiting materials check" between "ready" and "running". Customers without that step are forced through it or get stuck. Record the step as a fact; add a configurable guard if some must block on it.
- **Attribute drawn as a process state.** "Quality issue" in the middle of a production flow. It ties "is the work done" to "are the parts good", so production cannot finish while waiting for a verdict. Put the attribute on what it describes (for example, quantities: good, defective, on-hold) or give it its own machine.
- **Independent dimensions in one diagram.** Payment × shipment drawn as "paid-not-shipped", "shipped-not-paid", and so on. States multiply. Use separate machines, parallel regions or attributes.
- **State added for a board or a reminder.** "Setting up" or "overdue" as states. If they block nothing, they are derived display statuses.
- **Two states that react the same to every event.** Merge them, or keep them only if their business meaning, obligations or notifications differ; consider one state with a reason attribute.
- **Another object's condition drawn as this object's state.** "Credit hold" as an order state when credit belongs to the customer. Read the other object in a guard.

## Under-modeling

- **Guard spaghetti.** "has submitted, not returned, not approved" repeated across many events. The repeated combination is a hidden state.
- **Unnamed waiting.** The object sits waiting for a reply but stays in the previous state with only a `requested_at` field, so events during the wait are handled inconsistently. Name the wait and decide: state or display status.
- **Everything is "in progress".** Only "open" and "closed" exist and every rule lives in guards. Check which stated rules hold for a whole phase.

## Completeness

- **Waiting state with no exit.** No timeout handling, no cancel, no reminder.
- **"Otherwise reject" as a cover-up.** A catch-all branch that hides an undefined business case. Put the case on the open-questions list.
- **Linked event assumed to arrive in order.** B never considers receiving A's event before it has started or after it has finished.
- **Correction treated as a transition.** Fixing a wrong quantity reopens the whole lifecycle when only the record should change, or the reverse.
- **Validation claimed without rules.** "Reachability checked" written before any transition rules exist.
