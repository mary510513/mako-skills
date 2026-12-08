# Common Modeling

## Domain Extraction

Extract these from descriptions and files:

- Entities: durable business objects with identity.
- Value objects: descriptive objects without independent lifecycle.
- Events: things that happened and may need audit, replay, analytics, or integration.
- Relationships: ownership, membership, dependency, hierarchy, reference, composition.
- Lifecycle states: which objects have a lifecycle that controls behavior. Their states and transitions come from the object's state model (see SKILL.md), not from this extraction.
- Invariants: uniqueness, required relationships, allowed counts, time windows, authorization boundaries.
- Bounded contexts: places where the same noun means different things.

Use domain language first. Avoid naming tables or collections from UI labels unless the UI term is the actual business term.

## Conceptual Checklist

Before mapping to storage, answer:

- What object has identity, and who creates it?
- What data must be historically true versus currently editable?
- Which relationships are required at creation?
- Which relationships can change over time?
- Which deletes are real deletion, soft deletion, archival, or disassociation?
- Which values must be unique within a tenant, globally, or within a parent object?
- Which fields are derived and should not be stored unless needed for performance or history?
- What can change concurrently, and what protects it (version column, row lock, unique constraint)?

## API Contract Alignment

When an application layer exists, align database structure with API and validation models:

- Separate create, update, response, and persisted shapes when the framework supports it.
- Treat PATCH/update models as intentionally partial.
- Keep API nullability consistent with database nullability, or explain the translation.
- Include IDs, timestamps, and server-computed fields only in response/persisted models when appropriate.
- Check naming conversions such as snake_case database fields and camelCase JSON aliases.
- For GraphQL, check field nullability, connection/pagination shape, mutation response errors, and interface/union decisions.

## Output Guidance

For early-stage modeling, provide a conceptual model before physical schema. For existing projects, include a current-model summary before proposing the target model.
