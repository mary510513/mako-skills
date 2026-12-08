---
name: state-modeling
description: Use when designing, revising, or reviewing the state machine or lifecycle of a business object (order, work order, request, inspection, batch, equipment) at the conceptual level, when the user asks what states something should have or "can X happen after Y", when another skill needs an object's state model, or when the user says 狀態機, 狀態圖, 流程狀態, 生命週期. Not for UI component state, network protocols, game logic, or framework syntax.
---

# State Modeling

Model the lifecycle of a business object so that every state earns its place and every state × event combination has a decided outcome. Fix modeling mistakes first (states in the wrong place: over-modeling facts, attributes, optional steps or separate dimensions as states; under-modeling real states as scattered "has A, not B" guards), then completeness mistakes (dead ends, overlapping or missing guards, duplicates, concurrency, late or out-of-order events). A complete transition table built on wrong states only makes a wrong model look rigorous.

## Principles

- **No new state without evidence.** The burden of proof runs both ways: adding a state needs evidence, and so does removing or demoting an existing one.
- **The goal is not the fewest states.** It is the model that expresses the business rules completely with the fewest independent concepts and the least repeated logic.
- **Trace every important decision to its source.** Tag each one as:
  - `stated`: written in the requirements or said directly by the user.
  - `inferred`: follows from stated rules; show the chain.
  - `assumption`: cannot be derived; goes on the open-questions list.

  Only `stated` and `inferred` may justify a modeling decision. Never invent a business rule (such as "cannot be edited after approval" or "expires after three days") and then use it to prove a state is necessary.
- **Do not agree by default.** States proposed by the user, another document or an earlier model go through the same checks.
- **Conceptual level only.** Write business rules and business consequences ("notify QA", "move the batch to on-hold"). Leave out response codes, logging, table columns and framework syntax.
- When two models are both complete and reasonable, present the trade-off and let the user choose. Do not force a single answer.

## One model per object

Each object's model lives in one file, which every other skill reads instead of redefining states: where the project's documentation rules say, otherwise `docs/state/<object>.md`.

- Before Step 0, look for that file. If it exists, the request is a revision: work from it, and change only what the new input affects.
- Model the object's whole lifecycle, even when the request comes from planning one phase.
- Once Part 2 is delivered, save the model there: the confirmed Part 1 decisions, Part 2, and the remaining open questions. A revision edits the same file. Never keep two models of the same object.

## Workflow

Read `references/modeling-rules.md` before Step 2 and `references/anti-patterns.md` before Step 3. Read `references/output-templates.md` before writing either part of the output.

### Step 0: Fix the subject

- Which object is this machine about? Name it.
- For every candidate condition, which object does it belong to? A customer's credit limit belongs to the customer, not the order. "Machine cannot run while being set up" may belong to the equipment, not the work order.
- Does the subject need a state machine at all? If it has data but no phases that change what may happen, say so and stop. The word "process" alone does not justify one.

### Step 1: Inventory, without classifying

List subjects, actors, situations, events (with who or what triggers them: a person, the system, an external system, time), data and business rules found in the input. Aim for completeness only.

### Step 2: Classify and decide

Put every inventory item into one category: state, event, guard, recorded fact or attribute, derived display status, business consequence, or another dimension or object. Definitions are in `references/modeling-rules.md`.

Clear-cut facts and attributes (IDs, remarks, timestamps, operator names) go in one summary table without further argument. Every candidate state, and every contested item, goes through the questions below in full.

Start from "not a state". Use Q1–Q3 to gather evidence and Q4 to decide:

- **Q1** Does it change whether *other* events are allowed, or what they lead to? If not, it usually does not need its own state; it is a fact, attribute or display status. A terminal state that only blocks repeating its own entering event is still a state.
- **Q2** Can that difference be expressed with an existing fact plus a guard?
- **Q3** Does it have its own entering, leaving or ending events, and a rule that must hold the whole time it lasts? Ask: "after entering it, what can no longer be done until it is left?"
- **Q4 (decides)** Using the existing states plus guards, can the business rules be expressed completely and without repetition?
  - If yes, do not add the state.
  - If no, name the concrete reason with its source tag: a required lifecycle transition cannot be expressed clearly, the same guard combination repeats across several events, or an invariant cannot be kept in one place. A guard defined once and reused does not count as repetition. "It is clearer" is not a reason.
  - If both models are complete, prefer fewer independent concepts, less repeated logic and a smaller change impact. Only count changes the requirements already show will vary (per-customer settings, a planned next phase). Imagined future rules do not count.

Signals that are **not** verdicts. When one appears, recheck the item, but do not decide on it:

- It lasts a while: a fact with start and end times can record that.
- Someone must track how long it is stuck or be reminded: that can be computed from facts.
- Only some cases pass through it: tell an optional step from a branch outcome (`references/modeling-rules.md`).
- The number of events it affects: it depends on how events happen to be split, so it never decides.

Candidates that can hold at the same time are separate dimensions. Choose between an attribute plus guards, a parallel region of the same object, or a separate machine (criteria in `references/modeling-rules.md`). Do not split by default.

### Step 3: Check the model in both directions

- **Over-modeling**: any state that failed Q4; any state kept only for display or reminders; two states that react the same to every event. For the last case, also compare business meaning, obligations and what can follow. Two endings with different meanings may be one terminal state with a reason attribute, or two states if notifications or responsibilities differ.
- **Under-modeling**: the same "has A, not B" combination appearing in guards of several events; a waiting period that has no name in the model (state or display status?); the same state and event leading to different outcomes. For that last case, decide whether it is a legitimate guard branch, a missing state, or a read of another object, and give the reason.
- **Contested candidates**: an item is contested whenever a reasonable modeler could decide it differently, not only when you feel unsure. This includes choices between a state, a fact plus guard, a parallel region and a separate machine. For each, write both models and compare independent concepts, repeated logic and evidenced change impact.
- **Stop when** every candidate has a Q4 decision or is on the open-questions list. Do not flip a decision back and forth. Reopen one only when new evidence appears.

### Step 4: Links between machines

- Never merge linked machines into one table; that multiplies states.
- Mark every link as one of:
  - **push**: a transition in A sends an event to B. Write `trigger → B: event` in A's consequence, and give B's matrix a column for that event. B treats it as an ordinary event and fills every row of that column, including rows where it arrives "too early" or "too late".
  - **read**: a guard in B names A's current state explicitly ("first-article round = passed").
  - **aggregate**: a parent reacts to its children ("all shipments delivered", "any inspection failed"). Each child pushes `trigger → parent: re-evaluate`, and the parent's guard states the aggregate condition. Say what happens when a child is added or corrected after the parent has moved on.
- State the invariants that must hold across objects, and how each side reacts when a linked event is duplicated, delayed or arrives concurrently.

### Step 5: Build the transition rules

Name the initial and terminal states, then produce two layers (templates in `references/output-templates.md`):

1. **Coverage matrix** (states × events, including linked events). Every cell gets exactly one marker: `guarded` (details in layer 2), `reject` with a business reason, `record only` (no state change), or `n/a` with a reason. No blank cells.
2. **Guarded transition rules**: source state, event, guard, target state, business consequence, link. For every state × event with guards, the guards together must cover every case. If the outcome when none match cannot be derived from the input, put it on the open-questions list rather than writing a default such as "otherwise reject".

### Step 6: Verify against the rules built in Step 5

Check the actual rules, not the intent. Cite rows when reporting a problem.

- **Reachability**: every state can be reached from the initial state.
- **Dead ends**: classify each as a structural gap (a non-terminal state with no transition: report it as a model gap; if it is meant to be final, reclassify it as terminal), a business deadlock (transitions exist but cannot be met in practice: confirm with the user), or legitimate waiting (on an outside event; consider a reminder).
- **Guard overlap**: can two conflicting rules match the same state and event at once?
- **Guard gaps**: is the no-match outcome defined for every guarded cell?
- **Duplicates**: the same event arriving twice.
- **Concurrency**: different people or devices sending conflicting events to the same object.
- **Late or out-of-order events**, including entries recorded after the fact.
- **Corrections**: does correcting historical data reopen the lifecycle, or only change the record?
- **Permissions**: who may trigger each event.
- **Long waits**: default to a reminder that does not change state. Automatic transitions need a stated business reason.
- **Optional steps switched off**: is the flow still complete without them?

Fix what fails, then recheck only the affected rows.

## Output: deliver in two parts

Settle the model before writing detailed rules; rules built on unconfirmed assumptions get redone.

**Part 1, after Step 4. Stop here and hand it to the user.**

1. **Subject and verdict**: the subject from Step 0, the resulting states and machines, and the main changes compared with any existing model.
2. **Classification and decisions**: the summary table of clear-cut facts, plus Q1–Q4 answers with source tags for each candidate state and contested item, and the two-model comparison for each contested item.
3. **Links** between machines from Step 4.
4. **Open questions**: business decisions needed and risks found, each with its source tag and the decisions it affects. Put first the ones that would change the set of states or machines.

**Part 2, after the open questions that affect the model are answered.** Run Steps 5 and 6 on the confirmed model:

1. **Coverage matrix and guarded transition rules** for each machine, with links marked.
2. **Edge-case scenarios** derived from Step 6, written so they can be tested.
3. **Remaining open questions** that Steps 5 and 6 raised.
4. **Mermaid `stateDiagram-v2`** as a reading aid. The rules in item 1 take precedence over the diagram.

If the user answers only some questions, Part 2 may proceed when none of the unanswered ones would change the states or machines. Questions that affect only individual rules stay as open questions inside Part 2.

**When no one can answer** (an unattended or delegated run), produce both parts in one go. Mark every rule that depends on an assumption with the open question it depends on.

For a small review of an existing machine, output only the findings, the affected rows and the open questions.
