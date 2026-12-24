# NorthStar Admin UI (`NorthStar.UI`)

A standalone **Angular 18.2** operations and administration frontend for the **NorthStar** e-commerce platform. It provides 10 role-scoped admin modules designed to operate against the NorthStar backend API over same-origin `/api` and `/health` proxies, with strict TypeScript, signals, `OnPush` change detection, in-memory staff authentication, TOTP MFA flows, and strict Content Security Policy (CSP) compatibility.

## Main Features

1. **Business Dashboard (`/dashboard`)** — Role-scoped operational KPIs, orders requiring attention, payment reconciliation status, inventory alerts, period presets (`Today`, `7d`, `30d`, `90d`, custom range), comparisons, and CSP-safe SVG bar charts.
2. **Order Management (`/orders`, `/orders/:orderId`)** — Server-side filtered and sorted search, attention queue triage, multi-warehouse shipment creation, per-warehouse dispatch/delivery, physical return recording, staff-only internal notes, cancellation follow-ups, status timeline, and MFA step-up refund execution.
3. **Product & Brand Management (`/products`, `/products/new`, `/products/:id`, `/deleted`, `/brands`)** — Full product CRUD with `ETag` / `If-Match` optimistic concurrency, pricing and discounts, SKU & variant management, media gallery linking, review moderation, and soft-delete/restore lifecycle.
4. **Category Management (`/categories`)** — Parent-child hierarchy tree and search, create/edit/reparent with cycle and archived-parent validation, category images, storefront visibility toggle, archive safety blockers, and restore workflow with `ETag` concurrency.
5. **Inventory Management (`/inventory`, `/inventory/items/:productId`, `/inventory/warehouses`, `/inventory/movements`, `/inventory/alerts`)** — Warehouse CRUD, SKU/warehouse stock levels, idempotent stock mutations (`Idempotency-Key` header), immutable movement ledger, stock alerts (`Out of Stock`, `Low Stock`, `Unmapped`), and reconciliation workflows.
6. **Customer Management (`/customers`, `/customers/:id`)** — Customer directory (excluding staff accounts), server-side search and status filtering, order history and spending metrics, and audited suspend/reactivate actions.
7. **Wishlist Insights (`/reports/wishlist`)** — Privacy-preserving aggregated wishlist analytics (most wishlisted products, trending additions, conversion opportunities, activity timeline, and coverage indicators).
8. **Reports & Business Analytics (`/reports`, `/reports/:report`)** — Backend-aggregated reports (`Sales`, `Orders`, `Products`, `Categories`, `Inventory`, `Customers`, `Refunds & Payment Exceptions`) with store-timezone boundaries and audited CSV exports.
9. **Staff Users & RBAC (`/administration/staff`, `/administration/staff/:id`)** — Staff invitations, role and granular permission assignment, suspend/reactivate, session revocation, and fresh-MFA step-up verification.
10. **Audit Log & System Health (`/administration/audit`, `/connection`)** — Append-only audit log search with JSON diff inspection and CSV export, plus live readiness diagnostics.

## Screenshots

> Screenshots are not yet committed to this repository. Add captures under `docs/screenshots/` and update the links below.

| View            | Preview                                                     |
| --------------- | ----------------------------------------------------------- |
| Sign-In & MFA   | _Screenshot placeholder (`docs/screenshots/sign-in.png`)_   |
| Dashboard       | _Screenshot placeholder (`docs/screenshots/dashboard.png`)_ |
| Orders & Detail | _Screenshot placeholder (`docs/screenshots/orders.png`)_    |
| Products        | _Screenshot placeholder (`docs/screenshots/products.png`)_  |

## Technology Stack

- **Framework:** Angular `18.2` (standalone components, lazy-loaded routes, signals, `OnPush`)
- **Language:** TypeScript `5.5` (strict mode + strict Angular templates)
- **Reactive Utilities:** RxJS `7.8`
- **Styling:** Plain CSS design tokens and layout stylesheets (strict CSP `style-src 'self'` compatible, no inline styles)
- **Unit Testing:** Karma `6.4` + Jasmine `5.2` (ChromeHeadless)
- **E2E & Accessibility Testing:** Playwright `1.65` + `@axe-core/playwright`
- **Linting & Formatting:** ESLint `9` (`angular-eslint` `18.4`), Prettier `3`
- **Container Runtime:** Multi-stage Docker build (`node:22-slim` -> `nginx`)

## Architecture Overview

- **Standalone & Lazy-Loaded Routes:** Every feature module is lazy-loaded in `src/app/app.routes.ts` and guarded by `permissionGuard` against granular `ADMIN_PERMISSIONS`.
- **Authentication & Security Posture:**
  - Staff access tokens are stored **in memory only** (never in `localStorage` or `sessionStorage`).
  - Refresh tokens rely on an `HttpOnly`, `SameSite=Strict` cookie paired with double-submit XSRF protection (`X-XSRF-TOKEN`).
  - Built-in RFC 6238 TOTP MFA sign-in, enrollment, invitation acceptance, and step-up verification flows.
  - Strict CSP compatibility (`script-src 'self'`, `style-src 'self'`, `require-trusted-types-for 'script'`).
- **HTTP Interceptors:** `staffAuthInterceptor` (attaches in-memory bearer token and handles refresh/XSRF) and `apiErrorInterceptor` (normalizes RFC 7807 Problem Details errors).
- **Runtime Configuration:** Loaded from `public/config.json` (non-secret URLs only).

## Prerequisites

- **Node.js** `22.x` (matches the Docker build stage)
- **npm** `10+`
- **Google Chrome** (for Karma `ChromeHeadless` unit tests and Playwright E2E)
- A running compatible NorthStar backend API (default dev proxy target: `http://127.0.0.1:5212`)

## Installation

```bash
git clone <your-repo-url>
cd NorthStar.UI
npm ci
```

## Development

Start the Angular development server with the API proxy:

```bash
npm start
```

Open `http://localhost:4200`. Requests to `/api` and `/health` are proxied via `proxy.conf.cjs` to `http://127.0.0.1:5212` by default. Override the target using the `API_TARGET` environment variable:

```bash
# PowerShell
$env:API_TARGET = "http://localhost:5212"
npm start

# bash / zsh
API_TARGET=http://localhost:5212 npm start
```

### Quality & Testing Commands

```bash
npm run format:check   # Check Prettier formatting
npm run check:types    # Run strict TypeScript checks (app, spec, e2e)
npm run lint           # Run ESLint (TypeScript + Angular template + a11y rules)
npm run test:ci        # Run Karma/Jasmine unit tests in ChromeHeadless
npm run build          # Production build to dist/north-star.ui/browser
```

### Browser E2E Tests (Playwright + axe-core)

Build the app first, serve it under strict CSP headers, and run Playwright:

```bash
npm run build
npm run preview        # Terminal 1: serves dist on http://localhost:4201
npm run test:e2e       # Terminal 2: runs *.browser.spec.ts with axe-core checks
```

## Production Build

```bash
npm run build
```

Build output is emitted to `dist/north-star.ui/browser` with output hashing enabled and initial/component budget checks configured in `angular.json`.

When hosting in production:

- Serve over HTTPS with SPA fallback to `index.html` (returning `404` for missing static assets).
- Reverse-proxy `/api` and `/health` on the same origin.
- Send security headers including `Content-Security-Policy` (`style-src 'self'`, `script-src 'self'`, `require-trusted-types-for 'script'`), `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and `X-Frame-Options: DENY`.

## Environment Configuration

Runtime API paths are configured in `public/config.json` (no secrets belong in this file):

```json
{
  "apiBaseUrl": "/api",
  "baseUrl": "/api/catalog",
  "healthUrl": "/health"
}
```

| Environment Variable | Used By                     | Default                 | Purpose                                    |
| -------------------- | --------------------------- | ----------------------- | ------------------------------------------ |
| `API_TARGET`         | `proxy.conf.cjs`, `preview` | `http://127.0.0.1:5212` | Upstream backend URL for dev/preview proxy |
| `UI_PORT`            | `scripts/serve-built.mjs`   | `4201`                  | Port for local strict-CSP preview server   |
| `E2E_UI_URL`         | `playwright.config.ts`      | `http://localhost:4201` | Base URL for Playwright tests              |
| `E2E_ALLOW_WRITES`   | `playwright.config.ts`      | unset                   | Set to `1` to include live write specs     |

## Docker Deployment

A multi-stage `Dockerfile` and `nginx.conf` are included to build and serve the SPA on port `4201` with `/api` and `/health` proxied to `http://api:8080`.

```bash
docker build -t northstar-ui .
docker run --rm -p 4201:4201 northstar-ui
```

> Adjust `proxy_pass http://api:8080;` in `nginx.conf` if your backend service uses a different hostname or port on your Docker network.

## Project Structure

```text
.
├── .github/workflows/ci.yml   # GitHub Actions CI pipeline
├── docs/                      # Architecture, plans, and verification reports
├── e2e/                       # Playwright + axe-core browser tests
├── public/
│   ├── config.json            # Runtime API URL configuration (non-secret)
│   └── favicon.ico
├── scripts/
│   ├── serve-built.mjs        # Local strict-CSP production preview server
│   └── Test-LiveCatalog.ps1   # Optional live backend integration runner (Windows)
├── src/
│   ├── app/
│   │   ├── core/              # Staff auth, guards, interceptor, config, error handling
│   │   ├── features/          # Lazy-loaded admin modules
│   │   │   ├── administration/# Staff users, RBAC, audit logs
│   │   │   ├── auth/          # Sign-in, TOTP MFA, invite acceptance
│   │   │   ├── catalog/       # Products, variants, images, reviews, categories, brands
│   │   │   ├── customers/     # Customer directory and detail
│   │   │   ├── dashboard/     # KPI dashboard
│   │   │   ├── inventory/     # Stock, warehouses, movements, alerts
│   │   │   ├── orders/        # Orders, shipments, returns, refunds
│   │   │   └── reports/       # Analytics hub and wishlist insights
│   │   ├── layout/            # Application shell and navigation
│   │   ├── shared/            # Shared components, validation, charts, MFA step-up
│   │   ├── app.config.ts
│   │   └── app.routes.ts
│   ├── styles/                # Modular CSP-safe stylesheets
│   ├── index.html
│   ├── main.ts
│   └── styles.css
├── Dockerfile
├── nginx.conf
├── angular.json
├── eslint.config.mjs
├── playwright.config.ts
├── proxy.conf.cjs
└── tsconfig*.json
```

## Documentation

- [Admin Architecture, API Inventory & RBAC Matrix](docs/admin-architecture.md)
- [Admin Management Plan](docs/admin-management-plan.md)
- [Implementation Progress](docs/implementation-progress.md)
- [Engineering Verification Report](docs/verification-report.md)

## Contributing

Contributions are welcome! Please read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request.

For security disclosures, see [SECURITY.md](SECURITY.md).

## License

This project is licensed under the [MIT License](LICENSE).
