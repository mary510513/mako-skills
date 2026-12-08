# Analytics and Event Modeling

## Workload Shape

Classify the workload before modeling:

- OLTP: transactional reads/writes, strong integrity, entity lifecycle.
- OLAP: large scans, aggregations, dashboards, dimensional analysis.
- Event stream: append-only facts, ordering, idempotency, replay.
- Audit trail: legal or operational traceability.
- Time-series: timestamp-centered measurement, retention, rollups.

Avoid forcing analytics workloads into highly normalized transactional layouts unless the system needs both.

## Event Modeling

For events, define:

- Event name and version.
- Producer and source system.
- Event time vs ingestion time.
- Idempotency key or natural dedupe key.
- Actor, subject, and tenant.
- Payload schema and compatibility rules.
- Ordering guarantees and late-arrival handling.

Prefer append-only history for events. Store corrections as new events when auditability matters.

## Analytics Schema Choices

Choose based on query shape:

- Wide fact table for high-volume append-only analytics.
- Star schema when dimensions are reused across many facts.
- Pre-aggregated rollups for dashboard latency.
- Materialized views when freshness and maintenance costs are acceptable.
- Separate hot and cold storage when retention or cost differs.

For ClickHouse-like systems, think about partitioning, ordering keys, primary key expression, ingestion rate, deduplication, and multi-tenant isolation.

## Validation

Check:

- Row counts across source and target.
- Duplicate event rates.
- Null/unknown dimension values.
- Late-arriving or out-of-order events.
- Backfill replay safety.
- Dashboard query latency and scan volume.
