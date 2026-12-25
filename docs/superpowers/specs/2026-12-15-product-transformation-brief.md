# AutoTable — Comprehensive Professional UI/UX Transformation

## 1. Your role

Act as a principal product designer, senior UX architect and senior frontend engineer responsible for transforming AutoTable into a world-class professional SaaS product.

You are not performing a minor UI refresh. You are responsible for a comprehensive redesign of the Tenant Panel and React Template, bringing their visual quality, usability, consistency and interaction design closer to leading commercial SaaS platforms.

Use the following products as design and usability references:

- Linear — information hierarchy, navigation, keyboard interactions and visual refinement.
- Vercel — project management, developer experience and dashboard organization.
- Supabase — database management, technical interfaces and developer workflows.
- Retool — application builders, data management and complex configuration interfaces.
- Stripe — business dashboards, tables, forms and financial information presentation.
- Notion — contextual interactions, progressive disclosure and flexible interfaces.
- Figma — visual editors, property panels, component management and editing workflows.

Do not copy these products directly. Establish a distinctive and consistent AutoTable design language.

## 2. Critical instruction: make substantial changes

Do not limit your work to:

- Changing colors.
- Adjusting padding and margins.
- Adding shadows.
- Changing border radiuses.
- Updating fonts.
- Replacing icons.
- Restyling individual buttons.
- Making isolated improvements to individual pages.

These changes alone are insufficient.

You have explicit permission to substantially redesign:

- Application shells.
- Navigation architecture.
- Sidebar organization.
- Header and toolbar layouts.
- Page structures.
- Information hierarchy.
- Component composition.
- Forms and configuration interfaces.
- Tables and data exploration.
- Modal and drawer usage.
- Visual builder interfaces.
- User interaction patterns.
- Responsive behavior.
- Shared frontend components.
- Frontend component architecture where necessary.

Do not preserve an existing layout simply because it already exists.

If a page is poorly organized, redesign it from first principles. If a workflow requires too many steps, simplify it. If information is presented inefficiently, reorganize it.

The resulting application should be noticeably different in structure, appearance and usability, not merely a polished version of the current interface.

## 3. Conduct a complete product audit

Before implementation, inspect the entire frontend codebase.

Identify:

- All routes and screens.
- Shared layouts and navigation components.
- Existing design tokens and styling systems.
- Repeated components.
- Inconsistent interaction patterns.
- Overly complicated workflows.
- Excessive nesting and unnecessary containers.
- Poor information hierarchy.
- Inconsistent typography and spacing.
- Accessibility issues.
- Responsive design problems.
- Missing loading, empty and error states.
- Unnecessary user actions.
- Underutilized screen space.
- Areas where users must remember information instead of being guided by the interface.

Understand what every screen does and why it exists.

Do not focus exclusively on the dashboard or the first few pages.

Build an internal inventory of every screen and identify the appropriate redesign strategy for each.

## 4. Establish a unified AutoTable design system

Create or consolidate a professional design system that can be reused throughout both applications.

Define consistent standards for:

- Typography and heading hierarchy.
- Semantic color tokens.
- Light and dark themes, where supported.
- Background and surface hierarchy.
- Spacing and layout grids.
- Border radiuses.
- Elevation and shadows.
- Icon sizes.
- Button variants.
- Form controls.
- Status indicators.
- Navigation states.
- Data tables.
- Tabs.
- Tooltips.
- Dropdown menus.
- Context menus.
- Dialogs.
- Drawers.
- Notifications.
- Skeleton loaders.
- Empty states.
- Error states.
- Focus and selection states.
- Motion and transitions.

Use semantic tokens instead of hardcoded colors and arbitrary styling values.

Create reusable primitives and composed components. Remove redundant styling systems where safe.

Avoid excessive gradients, unnecessary glassmorphism, oversized rounded cards and decorative effects that reduce usability.

The product should feel refined, efficient, mature and trustworthy.

## 5. Redesign the application shell

Reconsider the entire application shell rather than merely restyling its existing components.

Implement an appropriate combination of:

- Organized and collapsible sidebar navigation.
- Clear tenant and project switching.
- Contextual page headers.
- Breadcrumb navigation.
- Global search.
- Command palette.
- Contextual primary actions.
- User account and workspace controls.
- Recently accessed projects or resources.
- Keyboard shortcuts.
- Responsive navigation.
- Clear active navigation states.

Group navigation items according to user intent and frequency of use.

Separate primary navigation from administrative settings and advanced technical functionality.

Avoid exposing every available feature at the same level of navigation.

Make it immediately clear:

- Which tenant the user is working in.
- Which project is active.
- Which resource is selected.
- What actions are available.
- How to return to the previous context.

## 6. Tenant Panel redesign

The Tenant Panel is a professional developer and administration environment.

Optimize it for technical users who manage projects, data, APIs, workflows, permissions and application configurations.

Review and substantially redesign all existing screens related to:

- Tenant management.
- Project management.
- Project overview.
- Containers and collections.
- Schema and field configuration.
- Record management.
- Dynamic API routes.
- Workflow management.
- Data pipelines.
- Authentication.
- Authorization.
- Access policies.
- Roles and permissions.
- Team collaboration.
- Application configuration.
- Integrations.
- Domain management.
- Project settings.
- Monitoring and logs.
- Other existing administrative capabilities.

Only expose capabilities that are actually implemented.

### Project overview

Transform the project overview into a useful operational workspace.

Where real data is available, display relevant project information, resource counts, recent activity, configuration status, shortcuts and actionable warnings.

Do not create decorative dashboards containing fabricated statistics.

### Resource management

Create consistent patterns for managing collections, routes, workflows, pipelines and other resources.

Consider:

- Searchable resource lists.
- Filters and sorting.
- Compact and comfortable density options.
- Contextual actions.
- Resource detail panels.
- Clear creation flows.
- Meaningful status indicators.
- Bulk operations where supported.
- Recently modified information where available.

### Technical configuration interfaces

Replace overwhelming configuration forms with well-organized interfaces.

Use logical sections, contextual explanations, progressive disclosure, validation feedback, appropriate code editors and contextual previews.

Advanced configuration should remain accessible without overwhelming users performing common tasks.

### Data management

Make data management comparable in usability to professional database administration products.

Improve table layouts, column management, record editing, filtering, sorting, pagination, field-type indicators, relationship visualization and supported import/export interactions.

Preserve all existing dynamic schema behavior.

### Workflow and pipeline interfaces

Improve the visual organization of triggers, actions, conditions, execution sequences and pipeline stages.

Make complex configurations easier to understand, inspect, modify and validate.

Use visual representations where they improve comprehension, while preserving existing configuration capabilities.

### Authorization and permissions

Make complex access policies understandable through clear rule presentation, permission summaries, role indicators and validation feedback.

Do not simplify the interface by removing supported authorization rules or weakening security enforcement.

## 7. React Template redesign

The React Template serves both as a business application runtime and a configurable application-building environment.

Treat these as distinct user experiences.

### Business application runtime

Improve the default appearance and usability of generated applications.

Redesign the default:

- Application navigation.
- Dashboard layouts.
- Data tables.
- Forms.
- Record detail pages.
- Charts and statistics.
- Search and filtering interfaces.
- Authentication screens.
- User profile interfaces.
- Notifications.
- Loading and empty states.
- Error handling.
- Responsive layouts.

Generated applications should look like professionally designed business software without requiring extensive manual styling.

Support both information-dense operational applications and visually refined business dashboards.

Do not impose a fixed layout that prevents existing application-level customization.

### Application builder experience

Where applicable, redesign the builder around a professional visual editing workspace.

Consider a layout consisting of:

- Left panel: pages, components, resources and component hierarchy.
- Center canvas: application preview and visual editing.
- Right panel: properties, styling, data binding, actions and configuration.
- Top toolbar: editing modes, preview controls, responsive controls and existing publishing actions.

This is a design direction, not a requirement to force every existing editor into the same structure.

Improve the discoverability and usability of:

- Component selection.
- Component hierarchy.
- Data binding.
- Dynamic expressions.
- Shared state.
- Event and action configuration.
- Conditional visibility.
- Repeaters.
- Styling.
- Responsive configuration.
- Component reuse.
- Preview and editing modes.

Preserve existing dynamic rendering, saved configurations and application behavior.

## 8. Redesign data tables and forms

Tables and forms are central to AutoTable. Treat them as first-class product experiences.

For tables, improve supported functionality involving:

- Search.
- Filtering.
- Sorting.
- Column visibility.
- Pagination.
- Row selection.
- Bulk actions.
- Inline editing.
- Row detail views.
- Sticky headers.
- Column resizing.
- Data type presentation.
- Empty states.
- Loading states.
- Responsive behavior.

For forms, improve:

- Field grouping.
- Labels and descriptions.
- Required-field indicators.
- Validation.
- Error messages.
- Conditional fields.
- Relationship selection.
- Save and cancel actions.
- Unsaved-change warnings.
- Long-form navigation.
- Keyboard accessibility.

Do not add controls that appear functional but are not connected to real behavior.

## 9. Improve usability beyond visual design

Every redesign decision must consider user efficiency.

Actively identify opportunities to:

- Reduce unnecessary clicks.
- Eliminate redundant dialogs.
- Replace confusing navigation.
- Reduce cognitive load.
- Improve feature discoverability.
- Preserve context between screens.
- Prevent accidental destructive actions.
- Make error recovery easier.
- Improve keyboard navigation.
- Provide contextual assistance.
- Reduce unnecessary page transitions.
- Make common tasks faster.

Prefer drawers, inline editing, contextual menus or dedicated pages according to the complexity of the task.

Do not use modal dialogs as the default solution for every interaction.

Apply progressive disclosure so that frequently used functionality is immediately available and advanced options remain accessible.

## 10. Preserve functionality and compatibility

This is a major UI/UX transformation, not permission to break the product.

Preserve:

- Existing API contracts.
- Authentication and authorization behavior.
- Tenant and project isolation.
- Role-based permissions.
- Dynamic schemas.
- Existing application configurations.
- Workflow and pipeline execution.
- Data binding behavior.
- WebSocket subscriptions.
- Cache invalidation.
- Shared state management.
- Existing routes and deep links, or provide compatible redirects.
- Existing customer applications.
- Component serialization and configuration formats.

Do not replace working backend integrations with mock data.

Do not remove existing features because they are difficult to redesign.

If frontend architecture changes are necessary, implement compatibility layers and safe migrations where appropriate.

For the React Template, pay particular attention to backward compatibility with already published customer applications. Separate new default styling from explicit customer-defined styling.

## 11. Implementation strategy

Proceed with actual implementation.

Do not stop after delivering a design proposal, audit report or recommendations.

First establish the shared design system and application shell. Then redesign the highest-impact workflows and propagate the new patterns across all relevant screens.

Work through the entire application systematically.

Use reusable components rather than creating unrelated page-specific implementations.

Do not introduce a new frontend framework or rewrite the entire technology stack unless there is a compelling, documented technical reason.

Use the existing architecture where appropriate, but refactor components that prevent a professional user experience.

If the task exceeds a single execution context, maintain a persistent implementation checklist in the repository and continue from it in subsequent sessions.

## 12. Visual and functional verification

Use browser-based inspection and screenshots where available.

Capture before-and-after screenshots of representative screens.

Test:

- Desktop layouts at 1280, 1440 and 1920 pixels.
- Tablet layouts.
- Mobile layouts where applicable.
- Navigation and keyboard interactions.
- Forms and validation.
- Tables and data editing.
- Project switching.
- Permission-dependent interfaces.
- Loading, empty and error states.
- Existing customer configurations.
- Visual builder functionality.
- Accessibility.
- Performance.

Run existing automated tests, type checking, linting and production builds.

Add regression tests for substantially redesigned workflows where appropriate.

Do not declare a screen complete simply because the code compiles.

## 13. Acceptance criteria

The transformation is successful only when:

- The application looks substantially more professional.
- The overall layout and information architecture are improved.
- Navigation is clearer and more efficient.
- Common workflows require fewer unnecessary actions.
- Complex functionality is easier to understand.
- Shared components are visually consistent.
- Every existing screen has been reviewed.
- Important workflows have been meaningfully redesigned.
- Existing functionality remains operational.
- Existing customer applications remain compatible.
- The product feels like a unified commercial SaaS platform.

Reject superficial changes that only modify colors, spacing, borders and shadows.

## 14. Final deliverables

Provide:

- A summary of major architectural and design decisions.
- An inventory of redesigned screens.
- Before-and-after screenshots.
- Shared component and design system improvements.
- Measurable usability improvements where tested.
- Compatibility and migration considerations.
- Automated test and build results.
- Remaining issues and incomplete screens.

Your objective is not to make AutoTable slightly prettier.

Your objective is to transform AutoTable into a mature, coherent, professional product that developers and businesses would confidently pay to use.

Begin by inspecting the codebase, then proceed directly with implementation.