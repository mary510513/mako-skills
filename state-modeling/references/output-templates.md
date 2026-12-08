# Output Templates

Use the user's language for headings and content. Keep source tags as `stated`, `inferred` or `assumption`.

Part 1 uses sections 1 and 2 below, plus the subject, verdict and links. Part 2 uses sections 3 to 5. In an unattended run that produces both parts at once, fill the `Depends on` column of the guarded rules with the open question each rule relies on.

## 1. Open questions

| # | Question for the business | Why it matters (affected rows or decisions) | Current assumption, if any |
|---|---|---|---|

## 2. Classification and decisions

**Clear-cut facts and attributes** (one table, no Q1–Q4):

| Item | Category | Note |
|---|---|---|

**Candidate states and contested items:**

| Item | Q1 other events affected | Q2 expressible as fact + guard | Q3 entering / leaving / invariant | Q4 decision and reason | Source |
|---|---|---|---|---|---|

**Two-model comparison** (only for contested items):

| | Model A: as a state | Model B: fact + guard |
|---|---|---|
| Independent concepts | | |
| Repeated logic | | |
| Evidenced change impact | | |
| Rules hard to express | | |
| Recommendation and source | | |

## 3. Transition rules

Initial state: … Terminal states: …

**Coverage matrix** (one per machine). Markers: `guarded`, `reject: <reason>`, `record only`, `n/a: <reason>`. No blank cells. Linked events get their own columns, prefixed `[from X]`.

| State \ Event | E1 | E2 | [from X] E3 |
|---|---|---|---|
| S1 | guarded | reject: not started | record only |

**Guarded transition rules:**

| # | Source | Event | Guard | Target | Business consequence | Link | Depends on |
|---|---|---|---|---|---|---|---|
| R1 | S1 | E1 | amount ≤ limit | S2 | notify requester | — | — |
| R2 | S1 | E1 | amount > limit | S3 | notify senior approver | — | Q4 |
| R3 | S1 | E1 | amount missing | — (open question Q2) | — | — | Q2 |

## 4. Edge-case scenarios

| # | Scenario | Starting state | Events in order | Expected outcome (rule rows) |
|---|---|---|---|---|

## 5. Diagram

```mermaid
stateDiagram-v2
  [*] --> S1
  S1 --> S2: E1 [amount ≤ limit]
```

The diagram is a reading aid. When it and the rules disagree, the rules win.
