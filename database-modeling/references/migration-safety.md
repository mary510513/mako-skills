# Migration Safety

## Expand / Backfill / Contract

Prefer this pattern for production systems:

1. Expand: add new tables, nullable columns, indexes, or compatibility paths without breaking existing code.
2. Backfill: populate new data in batches; make the job restartable and idempotent.
3. Dual write or translate: keep old and new representations consistent during rollout if needed.
4. Switch reads: move application reads to the new shape after validation.
5. Contract: remove old columns/tables only after confidence and rollback window.

## Rehearsal and Branching

Recommend rehearsal when data volume or risk is non-trivial:

- Run migration against a restored backup, staging clone, or database branch.
- Use production-like row counts and indexes.
- Capture runtime, locks, row counts, and error cases.
- Validate rollback or point-in-time restore options.
- For Neon-like Postgres branching, use branches for PR previews and migration dry runs when available.

## Locking and Safety Checks

Before proposing migration SQL, consider:

- Table size and write frequency.
- Lock type and duration.
- Online index creation support.
- Constraint validation mode.
- Backfill batch size and throttling.
- Foreign-key validation on existing rows.
- Replication lag and read replica impact.

Avoid irreversible destructive changes in the first deployment unless explicitly requested.

## Data Validation

Include reconciliation queries or checks:

- Source count equals target count.
- Required fields are populated.
- Foreign keys resolve.
- Unique constraints have no duplicates before enforcement.
- Old and new computed values match.
- Application can read both old and new records during transition.

## Rollback Planning

Define rollback by phase:

- Before switch: stop backfill and keep old reads.
- After switch: revert app reads while preserving dual writes if present.
- After contract: restore from backup or point-in-time recovery may be the only rollback.

State when rollback is not simple; for a forward-only migration, say so and how recovery works.
