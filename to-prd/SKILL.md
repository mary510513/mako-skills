---
name: to-prd
description: Turn the user's requirements and the current conversation into a PRD, clarifying what is being asked and developing the concepts into a functional design. Use when the user states a requirement and wants it written up as a PRD or design document, or says 寫 PRD, 設計文件, 需求文件, 功能設計, or 把需求整理成文件.
---

Ask the user whenever something about the requirement is unclear. If the user seems unsure what they want (the idea still abstract or fragmentary), call the Skill tool with "grill-me" first to work it into a complete idea.

Never present a guess as a requirement. Mark assumptions as assumptions, and list anything undecided in Further Notes.

A behavior you designed yourself is an assumption too, even when it seems the obvious way to meet a requirement: who has to log in and when, how long something stays active, what times out, what happens when two people use one device. Before you finalize the PRD, walk the user through each one that changes how people work, as what a person does step by step, and ask whether that is what they want. Record the answer in the user's words.

The PRD covers what the product should do. Rough module ideas are fine when they help explain a feature, but modularization, test scope, and stage division belong to `phase-dev-spec-planner`.

## Process

1. Explore the repo, if there is one. Use the project's domain glossary and respect any ADRs in the area you're touching, if they exist.

2. Clarify the requirements with the user until the scope and intended behavior are clear.

3. Write the PRD using the template below. Save it where the project's rules say requirements live, whether a docs folder or an issue tracker. If the project defines neither, ask. Apply a triage label only if the tracker already uses one.

<prd-template>

## Problem Statement

The problem that the user is facing, from the user's perspective.

## Solution

The solution to the problem, from the user's perspective.

## User Stories

A numbered list of user stories in the format:

1. As an <actor>, I want a <feature>, so that <benefit>

The stories must fully cover the requirement scope, including every actor and flow. There is no limit on how many.

## Functional Design

How the requirements become features. This can include:

- The features and how they behave
- Business rules, written as plain statements of what is or is not allowed and when ("an approved request can no longer be edited"). Do not list states or transitions: an object's state model is built once, during phase planning, by `state-modeling`, and these rules are its source
- Specific interactions
- Decisions the user has already made, including technical ones
- Rough module concepts, when they help explain a feature

Do NOT include specific file paths or code snippets.

Exception: if a prototype produced a snippet that encodes a decision more precisely than prose can (state machine, reducer, schema, type shape), inline it within the relevant decision and note briefly that it came from a prototype. Trim to the decision-rich parts, not a working demo.

## Out of Scope

What this PRD does not cover.

## Further Notes

Any further notes about the feature, including assumptions and undecided items.

</prd-template>
