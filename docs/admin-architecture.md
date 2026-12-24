# NorthStar Admin Management System — Architecture & Operations Reference

This document describes the integrated backend (`.NET 10 Modular Monolith`) and frontend (`NorthStar.UI`, Angular 18.2) architecture implemented for the NorthStar E-Commerce Admin Management System.

## 1. Modular Monolith Boundaries

Every backend module owns its own SQL schema, EF Core `DbContext`, migrations history table, domain model, and application handlers. No module queries another module's database tables directly; cross-module composition flows exclusively through Application-layer contracts.

```mermaid
flowchart LR
  UI["NorthStar.UI (Angular 18.2 Admin)"] --> API["NorthStarRebuilt Host"]
  Store["ecommerce-frontend (Angular 22.3 SSR)"] --> API

  API --> AdminApi["NorthStar.Api.Admin"]
  API --> AuthApi["NorthStar.Api.Auth"]
  API --> CatApi["NorthStar.Api.Catalog"]
  API --> InvApi["NorthStar.Api.Inventory"]
  API --> OrdApi["NorthStar.Api.Orders"]
  API --> PayApi["NorthStar.Api.Payments"]
  API --> CartApi["NorthStar.Api.Cart"]
  API --> WishApi["NorthStar.Api.Wishlist"]

  AdminApi --> AdminApp["NorthStar.Application.Admin"]
  AdminApp -.contracts.-> AuthApp["Auth Contracts (ICustomerDirectoryService)"]
  AdminApp -.contracts.-> CatApp["Catalog Contracts (ICatalogReportingService)"]
  AdminApp -.contracts.-> InvApp["Inventory Contracts (IInventoryReportingService)"]
  AdminApp -.contracts.-> OrdApp["Orders Contracts (IOrdersReportingService)"]
  AdminApp -.contracts.-> PayApp["Payments Contracts (IPaymentsReportingService)"]
  AdminApp -.contracts.-> WishApp["Wishlist Contracts (IWishlistInsightsService)"]
  AdminApi --> AuditInfra["NorthStar.Infrastructure.Admin (audit.AuditEvents)"]
```

### Module Schemas & New Migrations

| Module      | DbContext            | Schema      | Migration History Table        | New Admin Migration                          |
| ----------- | -------------------- | ----------- | ------------------------------ | -------------------------------------------- |
| Auth        | `AuthDbContext`      | `auth`      | `__AuthMigrationsHistory`      | `20261206131831_AddStaffAndCustomerProfiles` |
| Admin Audit | `AuditDbContext`     | `audit`     | `__AuditMigrationsHistory`     | `20261206131803_InitialAudit`                |
| Catalog     | `CatalogDbContext`   | `dbo`       | `__EFMigrationsHistory`        | `20261206171610_ExtendCategoryLifecycle`     |
| Inventory   | `InventoryDbContext` | `inventory` | `__InventoryMigrationsHistory` | `20261206171615_AddInventoryIdempotency`     |
| Orders      | `OrdersDbContext`    | `orders`    | `__OrdersMigrationsHistory`    | `ExtendAdminOrdersAndShipments`              |
| Payments    | `PaymentsDbContext`  | `payments`  | `__PaymentsMigrationsHistory`  | `AddPaymentLedgerAndRefundOperations`        |
| Wishlist    | `WishlistDbContext`  | `wishlist`  | `__WishlistMigrationsHistory`  | `AddWishlistActivityTracking`                |

## 2. Staff Security & RBAC Matrix

### Predefined Roles & Permissions

Six fixed roles map to 24 granular permissions (`NorthStar.Application.Common.Security.AdminPermissions`):

| Role                | Granted Capabilities                                                                                                                                                                                                              |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `SuperAdmin`        | All 24 permissions including `staff.read`, `staff.manage`, `audit.read`, `audit.export`, `system.read`, `orders.refund`, `reports.export`                                                                                         |
| `OperationsManager` | Dashboard (ops + analytics), Orders (read/manage/notes/cancel/return/refund), Catalog (read/manage), Inventory (read/manage/reconcile), Customers (read/manage), Reports (sales/ops/wishlist/export), Audit (read), System (read) |
| `CatalogManager`    | Dashboard (ops), Catalog (read/manage), Inventory (read), Reports (ops/wishlist)                                                                                                                                                  |
| `InventoryManager`  | Dashboard (ops), Catalog (read), Inventory (read/manage/reconcile), Reports (ops)                                                                                                                                                 |
| `OrderManager`      | Dashboard (ops), Orders (read/manage/notes/cancel/return), Inventory (read), Customers (read), Reports (ops)                                                                                                                      |
| `SupportAnalyst`    | Dashboard (ops + analytics), Orders (read/notes), Catalog (read), Inventory (read), Customers (read), Reports (sales/ops/wishlist)                                                                                                |

### Authentication & Session Controls

- **Audience Isolation:** Staff JWTs require `aud = StaffJwt:Audience` (default `NorthStar.Admin`), `token_use = staff`, `amr = mfa`, `sid`, and `pver`. Customer JWTs (including legacy `Admin` role claims) are rejected on all staff policies and cannot inspect other users' orders via `OrdersControllerBase.IsAdmin`.
- **Mandatory TOTP MFA:** RFC 6238 TOTP (`TotpService`) with protected secrets (`IDataProtectionProvider`) and 8 single-use hashed recovery codes (`StaffRecoveryCode`).
- **Cookie + XSRF Refresh:** `ns_staff_refresh` (`HttpOnly`, `SameSite=Strict`, `Path=/api/admin/auth`) + `ns_staff_xsrf` double-submit token sent via `X-XSRF-TOKEN`.
- **Live Session Validation (`IStaffSessionValidator`):** Every staff request verifies active session status, `30m` idle expiry (background polls with `X-Background-Poll: 1` do not extend idle activity), `8h` absolute expiry, account suspension, and `PermissionVersion` match.
- **Step-Up Fresh MFA (`FreshMfaRequirement`):** Sensitive actions (order refunds, staff invitations, role updates, suspension, session revocation) require MFA verification within the last `5` minutes; stale sessions receive `403` with `auth.fresh_mfa_required`, prompting an inline TOTP dialog in `NorthStar.UI`.
- **Last-SuperAdmin Invariant:** Role changes and staff suspension run inside a serializable/locked SQL transaction (`UPDLOCK, HOLDLOCK`) guaranteeing at least one active `SuperAdmin` always remains.

## 3. Admin API Endpoint Inventory

### Staff Auth & Administration (`NorthStar.Api.Auth`)

- `POST /api/admin/auth/login` — Credential verification, issues MFA enroll/verify challenge.
- `POST /api/admin/auth/mfa/enroll/start` & `POST /api/admin/auth/mfa/enroll/confirm` — TOTP enrollment + 8 recovery codes.
- `POST /api/admin/auth/mfa/verify` — TOTP or recovery code login verification; sets `ns_staff_refresh` + `ns_staff_xsrf`.
- `POST /api/admin/auth/mfa/step-up` — Refreshes `MfaVerifiedAtUtc` for sensitive operations.
- `POST /api/admin/auth/refresh`, `POST /api/admin/auth/logout`, `GET /api/admin/auth/me`
- `POST /api/admin/auth/invitations/accept` — Invitation onboarding into mandatory MFA enrollment.
- `GET /api/admin/staff`, `GET /api/admin/staff/{staffId}`, `GET /api/admin/staff/roles`
- `POST /api/admin/staff/invitations`, `POST /api/admin/staff/invitations/{id}/resend`, `POST /api/admin/staff/invitations/{id}/revoke`
- `PUT /api/admin/staff/{staffId}/roles`, `POST /api/admin/staff/{staffId}/suspend`, `POST /api/admin/staff/{staffId}/reactivate`, `POST /api/admin/staff/{staffId}/revoke-sessions`

### Catalog & Category Lifecycle (`NorthStar.Api.Catalog`)

- Existing product/variant/image/review/brand admin routes protected by `CatalogRead` / `CatalogManage` + audited mutations.
- `GET /api/catalog/admin/categories`, `GET /api/catalog/admin/categories/{categoryId}`
- `POST /api/catalog/admin/categories`, `PUT /api/catalog/admin/categories/{categoryId}` (`If-Match` / `ETag`)
- `PUT /api/catalog/admin/categories/{categoryId}/visibility` (`If-Match`)
- `POST /api/catalog/admin/categories/{categoryId}/archive` & `POST /api/catalog/admin/categories/{categoryId}/restore` (`If-Match`)
- Authoritative stock overlay on public/admin catalog reads (`IAuthoritativeStockReader`) + `409 Conflict` guard on legacy catalog stock routes when authoritative Inventory mode is enabled.

### Inventory Operations & Reconciliation (`NorthStar.Api.Inventory`)

- Warehouse CRUD (`/api/warehouses/*`), stock list/detail/movements/low-stock/out-of-stock (`/api/inventory/*`)
- Stock mutations (`/receive`, `/increase`, `/decrease`, `/adjust`, `/transfer`) with `Idempotency-Key` support (`StockIdempotencyRecord`) and audit trail.
- `GET /api/inventory/alerts/summary` — Distinct SKU OOS, low-stock, unmapped, and expired-reservation metrics.
- `GET /api/inventory/reconciliation/preview` & `POST /api/inventory/reconciliation/apply` — Batch-idempotent Catalog-to-Inventory cutover sync.

### Orders & Multi-Warehouse Fulfillment (`NorthStar.Api.Orders`)

- `GET /api/admin/orders`, `POST /api/admin/orders/search`, `GET /api/admin/orders/attention/summary`, `GET /api/admin/orders/{orderId}`
- `POST /api/admin/orders/{orderId}/process` — Splits order into per-warehouse `OrderShipment` rows.
- `POST /api/admin/orders/{orderId}/shipments/{shipmentId}/dispatch` & `/deliver` (plus legacy `/ship` and `/deliver` compatibility) — Auto-transitions parent order to `Shipped`/`Delivered` when all shipments complete.
- `POST /api/admin/orders/{orderId}/cancel` — Staff cancellation with durable `OrderPendingFollowUp` records and `POST /api/admin/orders/{orderId}/follow-ups/{followUpId}/retry`.
- `POST /api/admin/orders/{orderId}/returns` — Concurrency-safe (`UPDLOCK, HOLDLOCK`) quantity validation with sellable-only Inventory restock (`IInventoryReturnService`).
- `POST /api/admin/orders/{orderId}/notes` — Staff-only internal notes.

### Payments Ledger & Refunds (`NorthStar.Api.Payments`)

- `GET /api/admin/payments/orders/{orderId}` — Full capture/refund ledger (`PaymentTransaction`) and durable `RefundOperation` history.
- `GET /api/admin/payments/exceptions` — Late captures, duplicate captures, ambiguous/failed refunds, and reconciliation status.
- `POST /api/payments/orders/{orderId}/refund` — Requires `OrdersRefund` + `FreshMfa`; records durable `Pending -> Succeeded/Failed/Ambiguous` operation before invoking Stripe.

### Admin BI, Customers, Audit & Readiness (`NorthStar.Api.Admin`)

- `GET /api/admin/dashboard/operations`, `GET /api/admin/dashboard/analytics`
- `GET /api/admin/customers`, `GET /api/admin/customers/{customerId}`, `POST /api/admin/customers/{customerId}/suspend`, `POST /api/admin/customers/{customerId}/reactivate`
- `GET /api/admin/reports/{sales|orders|products|categories|inventory|customers|refunds|wishlist}`
- `GET /api/admin/reports/{reportKey}/export` — Enforces BOTH `reports.export` and the domain report permission; CSV cells neutralized against formula injection (`CsvSanitizer`) without contact PII; every export is audited.
- `GET /api/admin/audit`, `GET /api/admin/audit/{eventId}`, `GET /api/admin/audit/export`
- `GET /api/admin/system/readiness` — Multi-schema database and background-worker readiness summary.

## 4. Frontend Application Structure (`NorthStar.UI`)

```text
src/app/
  core/
    auth/            # StaffAuthService (in-memory token, cookie refresh, XSRF), guards, interceptor, models
    configuration/   # Runtime public/config.json loader
    http/            # ProblemDetails normalization (apiFailure / describeError)
  layout/shell/      # Permission-grouped navigation, theme toggle, session status, sign-out
  shared/            # StatusBadge, CSP-safe SVG BarChart, Pagination, ConfirmDialog, StepUpMfaDialog, ApiError
  features/
    auth/            # Sign-in, MFA verify/enroll, recovery codes, invitation acceptance
    dashboard/       # Role-scoped Business & Operations Dashboard
    orders/          # Orders search/attention queue & comprehensive Order Detail workspace
    catalog/         # Products, Variants, Media, Reviews, Deleted Products, Brands, Categories, System Health
    inventory/       # Stock list, Item Stock Detail + 5 stock ops, Warehouses, Movements, Alerts & Reconciliation
    customers/       # Customer directory, Customer Detail + order history + suspend/reactivate
    reports/         # 7-tab Business Reports Hub + CSV export, Wishlist Insights
    administration/  # Staff Users & Roles matrix, Staff Detail + role/session actions, Audit Log viewer & export
```

All feature routes are lazy-loaded and guarded by `staffAuthGuard` and `permissionGuard(...)`, redirecting unauthorized staff to `/unauthorized` without exposing restricted controls.
