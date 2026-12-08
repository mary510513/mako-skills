# NoSQL Modeling

## Start With Access Patterns

Design NoSQL models from reads, writes, consistency needs, and document growth:

- Point lookup by ID or tenant.
- List by parent, status, date, owner, or category.
- Search/filter/sort combinations.
- High-write paths and hot partitions.
- Update frequency of embedded child data.
- Cross-document consistency requirements.
- Retention, TTL, archival, and audit needs.

If access patterns are unknown, state that the proposed model is provisional.

## Embed vs Reference

Embed when:

- Child data is read with the parent most of the time.
- Child lifecycle is owned by the parent.
- Child cardinality is bounded.
- Atomic updates within the parent document matter.

Reference when:

- Child collections can grow without a predictable bound.
- Data is shared across parents.
- Independent updates would cause frequent parent rewrites.
- Queries need independent filtering, sorting, or aggregation over child data.

State the reason for each embed/reference decision.

## Document Design Checklist

- Avoid unbounded arrays and documents that can grow indefinitely.
- Watch document size limits such as MongoDB's 16MB limit.
- Include type/discriminator fields for polymorphic collections when useful.
- Use schema validation for critical invariants, not only app validation.
- Consider bucket, subset, outlier, computed, polymorphic, tree, and time-series patterns when they fit.
- Prefer explicit version fields for schema evolution when documents may have mixed shapes.

## Partition and Index Strategy

For partitioned systems such as Cosmos DB or DynamoDB-style designs:

- Choose partition keys from high-cardinality, common access paths.
- Avoid tenant keys that create hot partitions unless tenant traffic is naturally bounded.
- Avoid cross-partition scans for core user flows.
- Include sort keys or composite keys for ordered lists and range reads.
- Define TTL and secondary indexes only where they support known access patterns.

For MongoDB:

- Use compound indexes based on equality, sort, then range order.
- Ask for `explain()` output or Atlas Performance Advisor details when optimizing existing queries.
- Check redundant indexes and index count growth.

## Consistency and Duplication

Duplication is acceptable when it supports reads, but identify:

- Source of truth.
- Update propagation path.
- Staleness tolerance.
- Repair/reconciliation strategy.
- Transaction or saga boundary when multiple documents must change together.
