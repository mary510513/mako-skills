# Output Templates

Use these compact templates as starting points. Adapt them to the database engine and project conventions.

## ERD-Oriented Answer

Structure:

- **Assumptions**
- **Conceptual Model**
- **Mermaid ERD**
- **Schema Notes**
- **Open Questions**

Example Mermaid:

```mermaid
erDiagram
  ACCOUNT ||--o{ PROJECT : owns
  PROJECT ||--o{ TASK : contains
```

## Relational Schema Proposal

Structure:

- **Tables**: table name, purpose, key fields.
- **Relationships**: FK, cardinality, delete/update behavior.
- **Constraints**: unique, check, not null, tenant scoping.
- **Indexes**: each index tied to an access pattern.
- **Migration**: expand/backfill/switch/contract when changing existing data.
- **Validation**: tests, reconciliation queries, query plan checks.

## Existing Schema Refactor

Structure:

- **Current Model**: what exists and why it is limiting.
- **Target Model**: what changes and which domain rule each change supports.
- **Schema Diff**: add, change, deprecate, remove later.
- **Migration Plan**: phases, backfill, deployment order.
- **Data Risks**: locking, data quality, rollback, compatibility.
- **Validation**: dry run, count checks, application tests.

## NoSQL Proposal

Structure:

- **Access Patterns**
- **Collections / Documents / Items**
- **Embed vs Reference Decisions**
- **Partition / Key Strategy**
- **Indexes**
- **Consistency and Duplication Risks**
- **Schema Evolution**

Example document shape:

```json
{
  "pk": "tenant#...",
  "sk": "entity#...",
  "type": "...",
  "createdAt": "..."
}
```

## Analytics / Event Model

Structure:

- **Workload Type**: OLAP, event stream, audit, time-series.
- **Facts / Events**
- **Dimensions**
- **Partitioning / Ordering**
- **Ingestion and Idempotency**
- **Rollups / Materialized Views**
- **Validation**

## Architecture Decision Record

Structure:

- **Decision**
- **Context**
- **Options Considered**
- **Chosen Approach**
- **Tradeoffs**
- **Operational Impact**
- **Migration / Rollout**
- **Revisit When**
