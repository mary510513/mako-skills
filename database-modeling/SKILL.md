---
name: database-modeling
description: Design and revise database structures, data models, ERDs, schemas, migrations, indexes, constraints, SQL models, NoSQL document models, analytics/event models, and persistence-layer changes from product requirements, user descriptions, existing code, SQL files, ORM models, API specs, spreadsheets, sample data, or domain documents. Use when you need to infer entities and relationships, compare current and target schemas, propose normalized or pragmatic models, or plan safe database refactors.
---

# Database Modeling

Use this skill as a router for database and data-modeling work. Keep the first pass technology-neutral, then load only the reference files that match the task.

## Quick Workflow

1. Identify the target output: conceptual model, ERD, SQL schema, NoSQL schema, migration plan, query/index review, API model alignment, or architecture decision.
2. Inspect the available inputs (see Inputs To Inspect, plus the requirements) before proposing structure.
3. State assumptions when details are missing. Ask only when a missing answer materially changes the data model.
4. Load the smallest relevant reference set from the routing table.
5. Separate conceptual decisions from physical storage decisions.
6. Produce the requested artifact plus risks, validation steps, and open questions.

## Before Designing

Determine whether real data, released versions, or other consumers depend on the current structure, because that decides whether a compatibility path is needed. If unknown, ask; do not assume either way. When nothing depends on it, say so and offer a clean replacement as an option.

When a status field controls what may happen to an object, its states and transitions come from that object's state model: where the project's documentation rules say, otherwise `docs/state/<object>.md`. Map the model to columns, enum or lookup values, and constraints; do not design the states here. If no model exists, mark the field as an open question and say that `state-modeling` should define it first.

## Boundaries

Design only, unless asked to implement. Do not apply migrations or change any database without explicit approval, and only against a confirmed isolated or named target. Treat destructive changes as needing their own confirmation.

## Routing Table

Always start with `references/common-modeling.md` for domain/entity modeling unless the task is a narrow syntax-only edit.

Load these only when relevant:

- `references/sql-modeling.md`: relational design, Postgres/MySQL/SQLite, ORM schema, normalization, keys, constraints, RLS, joins, SQL indexes.
- `references/nosql-modeling.md`: MongoDB, Cosmos DB, DynamoDB-like key-value/document modeling, embed/reference decisions, partition keys, document growth, schema validation.
- `references/analytics-event-modeling.md`: event tables, audit trails, time-series, ClickHouse-style analytics, reporting, append-only workloads, ingestion decisions.
- `references/migration-safety.md`: existing-schema refactors, production migrations, expand/backfill/contract plans, rollback, database branching, data validation.
- `references/output-templates.md`: ERD, schema proposal, refactor plan, NoSQL proposal, ADR, and validation output templates.

For mixed requests, load multiple references in this order: common, storage-specific, migration-safety, output-templates.

## Inputs To Inspect

Prefer real project artifacts over inferred structure: existing migrations (`migrations/`, `db/migrate/`, `prisma/migrations/`, `schema.sql`, `structure.sql`), ORM or schema files, API contracts and validation schemas, data artifacts (CSV/XLSX, JSON samples, seed files, import/export examples, SQLite/DuckDB databases), and query behaviour (reports, search screens, batch jobs, aggregation queries, access-control rules).

When compliance or operations might matter, check audit history, soft delete, tenant isolation, PII handling, retention, legal traceability, scale, concurrency, and migration downtime tolerance.

## Required Output Shape

For substantial work, include:

1. **Assumptions**
2. **Conceptual Model**
3. **Proposed Schema or Model**
4. **Indexes / Access Patterns**
5. **Migration or Change Plan** when changing existing persistence
6. **Validation Plan**
7. **Risks and Open Questions**

For a small change, give only the schema diff, migration, and validation.

Use Mermaid ER diagrams when helpful. Keep diagrams readable; split large domains into bounded-context diagrams.
