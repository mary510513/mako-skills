# Data And Database Mapping

Use this reference when mapping current-phase requirements to database design, schema files, ORM models, ERDs, migrations, or inferred data structures.

## Inspect First

Prefer actual artifacts over inference:

- ERD diagrams or database design documents.
- SQL schema, migrations, or table descriptions.
- ORM models such as Prisma, Drizzle, TypeORM, Sequelize, SQLAlchemy, Django, Rails, Ecto, or Entity Framework.
- API DTOs, validation schemas, and TypeScript/Pydantic/Zod types.
- Seed data, CSV/XLSX samples, or JSON examples.

Use the `database-modeling` skill when the task requires deeper schema design, ERDs, migration safety, normalization, NoSQL modeling, analytics/event modeling, or persistence-layer refactors.

## Mapping Output

For the requested phase, include:

1. **Entities**
   - Entity name.
   - Source requirement or user flow.
   - Existing/proposed status.
   - Lifecycle in this phase.

2. **Tables / Collections / Models**
   - Existing tables used.
   - New tables proposed.
   - Fields used by each feature.
   - Required fields vs optional fields.
   - Defaults and generated fields.

3. **Relationships**
   - Cardinality.
   - Ownership.
   - Tenant/org boundary.
   - Foreign keys or references.
   - Cascade or delete behavior.

4. **Constraints And Indexes**
   - Unique constraints.
   - Check constraints or enum/state constraints.
   - Required indexes for lookup, filtering, sorting, or uniqueness.
   - RLS, tenant indexes, or security constraints when relevant.

5. **Data Lifecycle**
   - Create/update/archive/delete behavior.
   - Soft delete or retention rules.
   - Audit fields and history tracking.
   - Import/export implications.

6. **Gaps**
   - PRD requirements not supported by current schema.
   - Schema elements with unclear product meaning.
   - Future-phase schema pressure that affects current choices.

## Guardrails

- Only map data required for the requested phase.
- When proposing schema, label it as proposed.
- Separate product assumptions from database constraints.
- If a schema change could affect production data, call out migration risk and recommend a safe migration plan.
