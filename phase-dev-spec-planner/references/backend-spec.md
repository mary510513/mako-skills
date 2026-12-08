# Backend Specification

Use this reference when producing current-phase API, service, validation, permission, and integration specs.

## Inspect First

Look for existing backend conventions before inventing structure:

- Route handlers, controllers, RPC procedures, server actions, or service classes.
- DTOs, request validators, serializers, or schema validation.
- Auth and permission middleware.
- Error response conventions.
- Background job patterns.
- External integration wrappers.
- Test patterns.

If no codebase exists, stay API-style neutral unless the user provided one.

## Required Sections

For the requested phase, include:

1. **Backend Capabilities**
   - Capability name.
   - Related user flow.
   - Triggering frontend action or system event.
   - Business result.

2. **API / Service Contract Draft**
   - Endpoint, procedure, action, or method name.
   - Purpose.
   - Auth requirement.
   - Input shape.
   - Output shape.
   - Validation.
   - Common errors.
   - Related tables/entities.

3. **Business Rules**
   - State transitions: cite the object's state model and its rule rows (see State Models in SKILL.md); never redefine them here.
   - Derived values.
   - Uniqueness and conflict handling.
   - Idempotency requirements.
   - Audit or history requirements.

4. **Permissions**
   - Role/action matrix.
   - Ownership rules.
   - Tenant or organization isolation.
   - Field-level restrictions when relevant.

5. **Error Handling**
   - Validation errors.
   - Permission errors.
   - Not found and conflict errors.
   - External service failures.
   - Retry behavior where relevant.

6. **Jobs And Integrations**
   - Background jobs.
   - Scheduled tasks.
   - Notifications.
   - Imports/exports.
   - Third-party API interactions.

## Guardrails

- Avoid framework-specific names unless the project already uses that framework or the user requested it.
- Keep contracts detailed enough for frontend/backend alignment.
- Mark inferred contracts as drafts when no codebase or API style is provided.
