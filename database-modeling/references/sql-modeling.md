# SQL Modeling

## Relational Design Defaults

- Normalize by default through 3NF when the workload is transactional.
- Denormalize only for known read patterns, reporting needs, or operational constraints.
- Prefer explicit foreign keys, unique constraints, check constraints, and not-null constraints.
- Use junction tables for many-to-many relationships; give them room for metadata such as role, order, timestamps, or source.
- Prefer database-enforced integrity over application-only conventions.

## Keys and Constraints

Specify:

- Primary key strategy: UUID, bigint identity, natural key, composite key, or tenant-scoped key.
- Foreign-key behavior: restrict, cascade, set null, or soft-delete-compatible behavior.
- Unique constraints: global, tenant-scoped, parent-scoped, partial, or temporal uniqueness.
- Check constraints: enum-like status, numeric bounds, date ordering, mutually exclusive fields.
- Required fields: align not-null with creation flow and migration feasibility.

Nullable fields should represent real optionality. If nullability is temporary for migration, say so.

## Indexes and Query Evidence

Tie each index to an access pattern:

- Equality filters before range filters in composite indexes.
- Join keys and foreign keys that participate in common lookups.
- Sort order for list screens and pagination.
- Partial indexes for sparse or status-specific queries.
- Covering indexes only when the workload justifies extra write cost.
- RLS predicates and tenant filters, especially in Postgres/Supabase-style systems.

For Postgres reviews, ask for or inspect `EXPLAIN`/`EXPLAIN ANALYZE` when performance is the point. Look for sequential scans, bad row estimates, in-memory sorts, missing partial indexes, and policies that force table scans.

## ORM Alignment

When ORM files exist:

- Match naming and migration style already used by the project.
- Include model-level relation fields and database-level constraints.
- Check generated client/API types after schema changes.
- Avoid changes that require destructive migration unless the user explicitly accepts the data impact.

## Production Concerns

Consider transactions, connection pooling, lock duration, concurrent writes, isolation anomalies, and deployment order. For large tables, prefer additive migrations, batched backfills, and delayed constraint validation where the database supports it.
