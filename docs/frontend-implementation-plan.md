# Frontend implementation plan

## Baseline and decisions

Angular 18.2, TypeScript 5.5, RxJS 7.8, standalone starter, Zone.js, strict templates/TypeScript, plain CSS, Jasmine/Karma. No existing business features, HTTP client, design system, lint or E2E configuration. Preserve framework versions and test runner. Some installed skills target Angular 22; apply their architectural principles using Angular 18-compatible signals, explicit OnPush and typed reactive forms. `httpResource`/Signal Forms and zoneless defaults are unavailable and will not be introduced. Referenced workshop `style-guide/` files are absent. No workspace AGENTS.md found.

## Architecture

Single Catalog bounded context. `core/configuration` holds runtime API configuration; `core/http` normalizes failures through a functional interceptor. `features/catalog/data-access` owns typed HTTP contracts and endpoint paths; `features/catalog/pages` orchestrates user flows; `features/catalog/components` contains product form and variant/image/review editors. `shared` holds errors/loading, validation, confirmation and notices. `layout` owns shell/navigation. No global store library, abstract repository hierarchy or copied HTTP in components. All subscriptions have component lifecycle cleanup; switched reads cancel on query changes.

## Route and API-to-UI map

| Route         | Page               | Supported operations                                                                      |
| ------------- | ------------------ | ----------------------------------------------------------------------------------------- |
| /products     | Product management | Admin list, query filters, paging/sorting, detail/create links                            |
| /products/new | Create product     | POST product; active brand/category selectors                                             |
| /products/:id | Product workspace  | Admin detail, PUT product/status, soft delete; variant/stock/image/link/review operations |
| /deleted      | Deleted products   | Deleted list with all supported filters                                                   |
| /deleted/:id  | Deleted detail     | Deleted detail/reviews and restore; children read-only                                    |
| /browse       | Active catalog     | Public active list with supported filters                                                 |
| /browse/:id   | Public detail      | Public details/active variants and paged public reviews                                   |
| /brands       | Brands             | Active lookup list and creation                                                           |
| /categories   | Categories         | Active list/parent references and root creation                                           |
| /connection   | Connection status  | Live/readiness probes and configuration explanation                                       |
| /             | Redirect /products | No fabricated metrics dashboard                                                           |
| wildcard      | Not found          | Recovery link                                                                             |

## Shared components and state

Accessible labeled native controls, form field messages, reusable API-error panel with retry/trace ID, success announcements, pagination, native modal confirmation with focus trapping/restoration, and loading/empty states. Lists retain query parameters in URL; back/forward restores filters. Detail workspace sections separate product form, variants/stock/image assignment, media and reviews. A page-scoped session serializes writes and advances version from every receipt; 412 requires deliberate refresh. Read errors must never appear as empty success. Mutations preserve form input on failure and disable duplicate submission.

## Authentication

No authentication flow or fake guard because backend has no identity/access contract. Handle HTTP 401/403 with clear messages if a deployment layer returns them. Do not store tokens or invent roles. Document backend access-control requirement separately from functional coverage.

## Design plan and critique

NorthStar is a catalog operations workspace for managing apparel variants (size/color) and shared media. Use a compact persistent navigation rail, quiet header and wide working canvas, emphasizing product names, SKUs, stock and lifecycle. Main work uses semantic tables on desktop, stacked product rows on mobile, and a two-column product editor that collapses to one column. Detail section links remain native navigation anchors rather than custom tabs.

Tokens: midnight navy `#172b45`, signal blue `#2454c6`, paper `#f5f7fb`, white `#ffffff`, slate `#526176`, border `#dce3ed`; semantic green/red/amber paired with text. Type: locally installed Segoe UI with system fallback, deliberate 14/16/20/28/36px scale. Spacing: 4/8/12/16/24/32/48. Modest 6px control and 10px panel radii. No remote fonts, decorative stock imagery, invented data charts or identical metric cards. The distinctive element is a restrained NorthStar compass identity and blue navigation marker; content remains task-focused. Critique: a generic metric dashboard would suggest unsupported analytics, so start at the actual product catalog with lifecycle navigation instead.

## Testing

Retain Jasmine/Karma: HttpTestingController service tests for contracts/headers/scopes/errors; validators and product form behavior; stale version handling and duplicate write prevention. Add Playwright and axe (user selected Playwright) for real browser navigation, creation/editing, variants, stock, media assignment, reviews, soft delete/restore, network/error/concurrency cases, responsive layouts and automated accessibility. Contract fixtures exist only in tests; running application never fabricates API data. Live-write tests use explicitly marked disposable records and a separate test database where available. Never seed business rows to decorate the UI.

Quality commands: production `npm run build`, strict app/spec/E2E TypeScript, `npm run lint`, `npm test -- --watch=false --browsers=ChromeHeadless`, `npm run test:e2e`. Add ESLint compatible with Angular 18 without upgrading framework. Record environment failures and distinguish mocked browser coverage from live persistence coverage. Manual screen-reader certification and broad performance claims require separate evidence.

## Milestones

1. Complete API analysis and frontend plan before components.
2. Runtime configuration/proxy, typed API layer, errors, design tokens and shell; build/service checks.
3. Product lists/search/filter/paging, create/edit/lifecycle, lookups; build/form checks.
4. Variants, inventory, image sharing, reviews, public/deleted visibility; build and focused tests.
5. Browser/live API integration, E2E, axe/responsive checks, lint/production build and final engineering report.

Execution scope was explicitly authorized in the supplied request; milestone completion does not require another approval. This is repository-local work; no hosted Site or deployment is requested.
