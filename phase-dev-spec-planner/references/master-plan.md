# Master Plan

Use this reference when a phase is too large for one plan: its flows fall into two or more groups
that each change a different set of business data. The phase then gets one master plan and
several sub-plans, so the user accepts one part at a time and later parts are specified with what
the earlier ones taught.

## Deciding the split

1. List the phase's flows. A flow is a sequence of steps a user completes from start to end (the
   documents' flow diagrams, use cases or user stories). For each flow, list the business objects
   it creates or changes, and the screens it uses.
2. Group the flows: flows that change the same objects or use the same screens go in one group,
   because splitting them would make several plans change the same code. A group of one small
   flow joins the group whose objects it uses most.
3. One group: write one plan as usual; there is no master plan.
4. Two or more groups: each group becomes a sub-plan, in dependency order (a sub-plan whose flows
   need another's objects comes after it), and one integration sub-plan comes last. Show the user
   the split before writing anything else: each sub-plan's name, its flows, and the order. Write
   the master plan only after the user agrees.

Base the groups only on the flows and objects the documents describe. A grouping that the
documents do not settle (a flow that fits two groups equally, an order that depends on what the
user wants to use first) is the user's to decide.

## The master plan

One file beside the sub-plans, for example `<phase folder>/master-plan.md`. It holds no stages
and no acceptance criteria.

```markdown
# [Phase Name] Master Plan

## Goal
[What the whole phase makes possible.]

## Sub-plans
| Order | Sub-plan | Flows | What the user can accept when it is done | Depends On | Plan file | Status |
|---|---|---|---|---|---|---|

## Shared decisions
Decided once here; every sub-plan follows them and none decides them again.
- Data model: [the objects each sub-plan creates or changes, and who owns each]
- Terms: [names used across sub-plans]
- Shared mechanisms: [mechanisms more than one sub-plan uses, and which sub-plan builds each]
- Interfaces between sub-plans: [interface, the sub-plan that produces it, the ones that consume it]

## Changes
[Date, what changed in this master plan and why.]
```

Status is `not written`, `planned`, `in progress`, `complete` (merged), copied from each sub-plan.

## Sub-plans

- Write only the next sub-plan as a full Stage Plan and Phase Spec; the later ones stay one row in
  the master plan. Each sub-plan's Stage Plan starts with `Master plan: [path]`.
- Before writing the next sub-plan, compare the master plan's shared decisions with what the
  completed sub-plans actually built (their run records and follow-ups). When a decision changed,
  update the master plan first and record it under Changes, then write the sub-plan from it.
- A sub-plan builds a shared mechanism only when the master plan assigns it; a sub-plan that finds
  it needs one that is not assigned stops and asks to update the master plan.
- Each sub-plan's integration stage also runs, end to end, the flows of completed sub-plans that
  its own flows touch.

## The integration sub-plan

The last sub-plan. Its stages:
- run every flow that crosses sub-plans from start to end, with the data the earlier sub-plans
  create;
- check that the shared decisions and the project's cross-cutting rules (for example its UI rules)
  are applied the same way in every sub-plan, and fix what is not;
- end with the project's full test command.

It also runs the flows of earlier plans outside this master plan that its flows touch, so no
separate integration above it is needed.
