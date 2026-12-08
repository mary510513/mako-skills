# Frontend Specification

Use this reference when producing current-phase frontend pages, components, states, and user flows.

## Inspect First

Look for existing frontend conventions before inventing structure:

- Routes, layouts, page components, and navigation patterns.
- Component libraries and design system usage.
- Form handling, validation, and error display patterns.
- Data fetching and mutation patterns.
- Authentication and role-aware rendering.
- State management conventions.

If no codebase exists, stay framework-neutral unless the user provided a stack.

## Required Sections

For the requested phase, include:

1. **Pages / Routes / Views**
   - Name.
   - Purpose.
   - User roles.
   - Entry points.
   - Primary actions.
   - Related backend APIs or data needs.

2. **User Flows**
   - Primary happy path.
   - Important alternate paths.
   - Permission-denied paths.
   - Empty, loading, and error paths.

3. **Components**
   - Reusable components.
   - Page-specific components.
   - Form components.
   - Table/list/detail components.
   - Dialogs, drawers, confirmations, or toasts.

4. **Forms And Validation**
   - Fields.
   - Required/optional rules.
   - Client-side validation.
   - Server-side validation reflected in UI.
   - Submit success and failure behavior.

5. **State And Data**
   - Data fetched on page load.
   - Mutations triggered by user actions.
   - Optimistic updates, refresh behavior, or invalidation needs.
   - Local UI state.

6. **UX Requirements**
   - Responsive behavior when relevant.
   - Accessibility requirements.
   - Copy-sensitive states if domain language matters.

## Guardrails

- Do not specify future-phase screens unless they are required placeholders for current navigation.
- Keep UI detail proportional to the PRD. If visual design is unknown, specify behavior and structure, not styling.
- Map every frontend item to a requirement or user flow.
- Mark inferred components as assumptions.
