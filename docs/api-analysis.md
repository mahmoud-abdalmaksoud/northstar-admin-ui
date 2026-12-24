# NorthStar Catalog API analysis

Inspected 2026-11-16. Source: sibling `NorthStarRebuilt` repository. Backend files were read without alteration. Existing backend working-tree changes belong to the user.

## Architecture and execution

The .NET 10 host (`NorthStarRebuilt/Program.cs`) composes MVC controllers in `NorthStar.Api.Catalog`, MediatR 12.5 CQRS handlers and FluentValidation 12.2 in `NorthStar.Application.Catalog`, the product aggregate/value objects in `NorthStar.Domain.Products`, EF Core SQL Server persistence, and `NorthStar.Infrastructure.Catalog` migration/configuration/readiness services. Commands execute a transaction, load the product aggregate, check its rowversion, apply domain rules and commit once. Queries project primitive read mappings with SQL filtering/paging. Child writes also advance the parent rowversion. Cancellation flows through the dispatcher to persistence.

Normal startup never migrates or seeds. Development-only `--initialize-catalog` explicitly applies migrations. Live and readiness probes are separate. Swagger UI and `/openapi/v1.json` are Development-only. The OpenAPI transformer documents ETag headers; controllers and handlers remain authoritative.

## Authentication and authorization

**None implemented.** No authentication services, authentication middleware, authorization attributes, identity endpoints, refresh tokens, roles, permissions or current-user endpoint exist. Admin paths select data visibility and do not authorize callers. Public reviews hide user IDs; management/deleted reviews disclose them. Frontend login or role claims would be fictional. A trusted deployment access layer or a backend identity/authorization implementation is required before exposing management operations to untrusted users. No browser token storage is needed.

## Inventory by business domain

All routes below are anonymous in the current host. `C=/api/catalog`, `A=C/admin/products`, `P={productId:guid}`, `V={variantId:guid}`, `I={imageId:guid}`, `R={reviewId:guid}`. Every existing-product write requires one quoted strong `If-Match` containing the current eight-byte Base64 rowversion. Successful product writes return `Mutation` and ETag; creation returns 201, other product writes 200. Requests are JSON unless stated otherwise.

| Domain       | Method and endpoint               | Purpose / request                      | Response                 | Validation / relationships                                | UI implication                   |
| ------------ | --------------------------------- | -------------------------------------- | ------------------------ | --------------------------------------------------------- | -------------------------------- |
| Catalog      | GET C/products                    | Active, nondeleted list; ProductSearch | Page<Summary>            | Active products only                                      | Browse catalog                   |
| Catalog      | GET C/products/P                  | Active detail                          | Details + ETag           | Active variants only; brand/category/images               | Public detail                    |
| Reviews      | GET C/products/P/reviews          | page, pageSize                         | Reviews                  | Active root; userId null                                  | Public review pagination         |
| Products     | GET A                             | ProductSearch plus isActive            | Page<Summary>            | Nondeleted, including inactive                            | Management list/filter           |
| Products     | GET A/P                           | Management detail                      | Details + ETag           | All nondeleted children                                   | Edit/detail workspace            |
| Products     | POST A                            | ProductInput                           | Mutation, 201 + Location | SKU unique; optional active brand/category                | Create product                   |
| Products     | PUT A/P                           | ProductInput (full replacement)        | Mutation                 | Optional nulls clear assignments/prices                   | Edit product                     |
| Products     | PUT A/P/status                    | {isActive:boolean}                     | Mutation                 | Independent of editable fields                            | Activate/deactivate              |
| Lifecycle    | DELETE A/P                        | No body                                | Mutation                 | Soft delete; retain children and reserve SKUs             | Confirm move to deleted          |
| Lifecycle    | GET A/deleted                     | ProductSearch                          | Page<Summary>            | Deleted only                                              | Deleted products                 |
| Lifecycle    | GET A/deleted/P                   | No body                                | Details + ETag           | Retained children; read-only                              | Deleted detail                   |
| Lifecycle    | GET A/deleted/P/reviews           | page, pageSize                         | Reviews                  | Includes userId                                           | Deleted reviews                  |
| Lifecycle    | POST A/deleted/P/restore          | No body                                | Mutation                 | Restored product remains inactive                         | Restore then optionally activate |
| Variants     | POST A/P/variants                 | VariantInput + stockQuantity           | Mutation, resourceId     | Size/color/SKU; nonnegative stock/override                | Add variant                      |
| Variants     | PUT A/P/variants/V                | VariantInput                           | Mutation                 | Full details replacement; stock/status separate           | Edit variant                     |
| Variants     | DELETE A/P/variants/V             | No body                                | Mutation                 | Child belongs to product                                  | Confirm remove                   |
| Variants     | PUT A/P/variants/V/status         | {isActive:boolean}                     | Mutation                 | Product/variant membership                                | Toggle availability              |
| Inventory    | POST A/P/variants/V/stock/restock | {quantity:int}                         | Mutation                 | Positive delta; int32 overflow rejected                   | Restock                          |
| Inventory    | POST A/P/variants/V/stock/reduce  | {quantity:int}                         | Mutation                 | Positive delta; cannot exceed stock                       | Reduce stock                     |
| Media        | POST A/P/images                   | {imageUrl,sortOrder,makePrimary}       | Mutation, resourceId     | HTTP(S) URL; first image becomes main                     | Add URL                          |
| Media        | PUT A/P/images/I                  | {imageUrl,sortOrder}                   | Mutation                 | Existing image on product                                 | Edit URL/order                   |
| Media        | DELETE A/P/images/I               | No body                                | Mutation                 | Clears variant links; selects next primary                | Confirm remove image             |
| Media        | PUT A/P/images/I/primary          | No body                                | Mutation                 | One main image                                            | Set primary                      |
| Media        | PUT A/P/variants/V/images/I       | No body                                | Mutation                 | Existing shared image; duplicate rejected                 | Assign to variant                |
| Media        | DELETE A/P/variants/V/images/I    | No body                                | Mutation                 | Existing image/variant membership                         | Unassign                         |
| Reviews      | GET A/P/reviews                   | page, pageSize                         | Reviews                  | Includes author ID                                        | Moderation listing               |
| Reviews      | POST A/P/reviews                  | {userId,rating,comment?}               | Mutation, resourceId     | UserId required, rating 1–5                               | Record review                    |
| Reviews      | DELETE A/P/reviews/R              | No body                                | Mutation                 | Removes review and recalculates average                   | Confirm moderation               |
| Organization | GET C/brands                      | None                                   | Brand[]                  | Active only                                               | Brand selectors/list             |
| Organization | GET C/categories                  | None                                   | Category[]               | Active only; parentCategoryId                             | Category selectors/list          |
| Organization | POST C/admin/brands               | {name}                                 | Brand, 201               | Trimmed 1–200 characters                                  | Create brand                     |
| Organization | POST C/admin/categories           | {name}                                 | Category, 201            | Trimmed 1–200 characters; root only                       | Create category                  |
| Operations   | GET /health/live                  | None                                   | text Healthy             | No DB access                                              | Connection diagnostics           |
| Operations   | GET /health/ready                 | None                                   | text Healthy/Unhealthy   | DB connection and exact migration history; 503 on failure | Readiness diagnostics            |

## Contracts

JSON uses ASP.NET camelCase (notably `sku` and `variantSKU`), numeric prices, UUID strings, UTC ISO date strings and camelCase string enum serialization. DTOs are direct, without a result envelope.

- `Page<T>`: `{items:T[],page:number,pageSize:number,totalCount:number}`. No totalPages field. Compute ceil(totalCount/pageSize).
- `Summary`: `id,name,sku,basePrice,discountPrice:number|null,isActive,isFeatured,averageRating,version,brandId:string|null,brandName:string|null,categoryId:string|null,categoryName:string|null,createdAt,deletedAt:string|null`.
- `Details`: Summary fields plus `description:string,reviewCount:number,updatedAt:string|null,images:Image[],variants:Variant[]`.
- `Image`: `{id,imageUrl,sortOrder:number,isMain:boolean}`.
- `Variant`: `{id,size,color,variantSKU,stockQuantity:number,priceOverride:number|null,isActive:boolean,imageIds:string[]}`.
- `Reviews`: `{productId,version,reviews:Page<Review>}`; `Review`: `{id,rating:number,comment:string,createdAt,userId:string|null}`.
- `Mutation`: `{productId,version,resourceId:string|null}`. `version` is an unquoted token; ETag is its quoted form.
- `Brand`: `{id,name}`; `Category`: `{id,name,parentCategoryId:string|null}`.
- `ProductInput`: `{name,description:string|null,sku,basePrice:number,discountPrice:number|null,isFeatured:boolean,brandId:string|null,categoryId:string|null}`. Create defaults featured to false. PUT replaces every field and never changes activation or children.
- `VariantInput`: `{size,color,variantSKU,priceOverride:number|null}`. Add also accepts stockQuantity (default zero). Edit does not set stock.

`ProductSearch`: page=1, pageSize=20 (1–100), search up to 200 characters (literal name/SKU prefix), optional brandId/categoryId/isFeatured, sort=`createdAt|name|sku|basePrice`, descending=true. Admin nondeleted list alone accepts isActive. Exact category matching; no descendant expansion. Stable ID tie-break. Reviews are newest-first, then ID.

## Validation and domain rules

- Name: trimmed, nonblank, max 200; description: optional, trimmed, max 2000.
- Product/variant SKU: trimmed, uppercased, max 50; `^[A-Z0-9][A-Z0-9-]*$`. Separate global unique namespaces include deleted records; product SKU must also differ from its own variant SKUs.
- Base/override price: 0–9999999999999999.99 (`decimal(18,2)` storage). Discount: null or 0 through base price. The API has no currency contract; UI must not invent a currency. JavaScript cannot represent the entire decimal(18,2) range precisely: UI conservatively limits entered prices to 9999999999.99 for reliable cents and documents this compatibility limit.
- Variant size: trimmed required, max 50; color: trimmed required, max 100. Stock: int32, initial >=0; delta integer >0; resulting stock 0–2147483647.
- Image: absolute HTTP(S) URL, max 2048, sort order integer >=0. Shared image ownership checked. Removing main chooses lowest order remaining image.
- Review: nonblank userId (not validated against an identity service), integer rating 1–5, optional trimmed comment max 500. Average recalculates after add/remove.
- New brand/category assignments must exist and be active. Existing inactive assignments can be retained or cleared. Selectors must retain current values absent from active lookups.
- Delete deactivates the product and records UTC deletion; restore clears deletion and leaves inactive. Deleted aggregates accept restoration only.

## Errors and concurrency

Problem JSON: `{type,title,status,instance,traceId,errors:[{code,message,field:string|null}]}`. Binding errors use the same array. Fields are camelCase, with `If-Match` special-cased. 400 validation/binding, 404 missing or outside visibility scope, 409 domain/SKU/stock conflict, 412 stale version, 428 missing precondition, generic 500 for unexpected errors. Missing/blank If-Match=428; weak, wildcard, multiple, unquoted, malformed tags=400. UI must display field and summary messages, preserve edits, and offer explicit reload on stale data. Never automatically replay writes (especially stock changes). Network failure after a write has uncertain outcome: reload before repeating it.

## Workflows and integration

Create optional lookups → create active product → edit/clear assignments and prices → add variants → adjust stock/status → add image URLs → select primary/order/assign shared images → record/page/moderate reviews → deactivate or soft-delete → browse deleted details/reviews → restore inactive → reactivate. Public browsing uses its own active-only endpoints.

Use a centralized relative `/api/catalog` base and same-origin reverse proxy. Development proxy points to existing HTTP profile port 5212; backend does not enable CORS. Health routes also proxy. Product list queries cancel obsolete reads; all writes serialize per aggregate through disabled submission state and fresh response version. Image previews allow only HTTP(S) and do not bypass Angular sanitization.

## Missing / ambiguous capabilities

No identity/login/roles, audit actor stamping, users listing, upload/download/storage endpoint, bulk mutation, PATCH, physical product deletion, child detail route, review editing, lookup editing/deletion/status, category tree editing, analytics totals or currency metadata. Do not provide these as simulated features. Authentication and monetary precision/currency contracts need backend design before external production use. ParentCategoryId may be read but cannot be assigned on category creation. Readiness checks migration history, not arbitrary schema drift.

Live OpenAPI and browser verification findings are recorded in `implementation-progress.md` and `verification-report.md` as execution proceeds.
