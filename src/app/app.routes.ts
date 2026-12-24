import { Routes } from '@angular/router';
import { permissionGuard } from './core/auth/staff-auth.guards';
import { ADMIN_PERMISSIONS } from './core/auth/staff-auth.models';
import { pendingChangesGuard } from './core/pending-changes.guard';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
  {
    path: 'sign-in',
    title: 'Sign in · NorthStar Admin',
    loadComponent: () =>
      import('./features/auth/pages/sign-in/sign-in.component').then((m) => m.SignInComponent),
  },
  {
    path: 'sign-in/verify',
    title: 'Verify sign in · NorthStar Admin',
    data: { mode: 'verify' },
    loadComponent: () =>
      import('./features/auth/pages/sign-in/sign-in.component').then((m) => m.SignInComponent),
  },
  {
    path: 'sign-in/enroll',
    title: 'Authenticator setup · NorthStar Admin',
    data: { mode: 'enroll' },
    loadComponent: () =>
      import('./features/auth/pages/sign-in/sign-in.component').then((m) => m.SignInComponent),
  },
  {
    path: 'sign-in/accept-invite',
    title: 'Accept invitation · NorthStar Admin',
    data: { mode: 'accept-invite' },
    loadComponent: () =>
      import('./features/auth/pages/sign-in/sign-in.component').then((m) => m.SignInComponent),
  },
  {
    path: 'unauthorized',
    title: 'Access restricted · NorthStar Admin',
    loadComponent: () =>
      import('./shared/unauthorized.component').then((m) => m.UnauthorizedComponent),
  },
  {
    path: 'dashboard',
    canActivate: [permissionGuard([ADMIN_PERMISSIONS.dashboardView])],
    title: 'Dashboard · NorthStar Admin',
    loadComponent: () =>
      import('./features/dashboard/pages/dashboard/dashboard.component').then(
        (m) => m.DashboardComponent,
      ),
  },
  {
    path: 'orders',
    canActivate: [permissionGuard([ADMIN_PERMISSIONS.ordersRead])],
    title: 'Orders · NorthStar Admin',
    loadComponent: () =>
      import('./features/orders/pages/order-list/order-list.component').then(
        (m) => m.OrderListComponent,
      ),
  },
  {
    path: 'orders/:orderId',
    canActivate: [permissionGuard([ADMIN_PERMISSIONS.ordersRead])],
    title: 'Order details · NorthStar Admin',
    loadComponent: () =>
      import('./features/orders/pages/order-detail/order-detail.component').then(
        (m) => m.OrderDetailComponent,
      ),
  },
  {
    path: 'products',
    canActivate: [permissionGuard([ADMIN_PERMISSIONS.catalogRead])],
    title: 'Products · NorthStar Admin',
    data: { scope: 'admin' },
    loadComponent: () =>
      import('./features/catalog/pages/product-list/product-list.component').then(
        (m) => m.ProductListComponent,
      ),
  },
  {
    path: 'products/new',
    canActivate: [permissionGuard([ADMIN_PERMISSIONS.catalogManage])],
    canDeactivate: [pendingChangesGuard],
    title: 'New product · NorthStar Admin',
    loadComponent: () =>
      import('./features/catalog/pages/product-create/product-create.component').then(
        (m) => m.ProductCreateComponent,
      ),
  },
  {
    path: 'products/:id',
    canActivate: [permissionGuard([ADMIN_PERMISSIONS.catalogRead])],
    canDeactivate: [pendingChangesGuard],
    title: 'Product workspace · NorthStar Admin',
    data: { scope: 'admin' },
    loadComponent: () =>
      import('./features/catalog/pages/product-detail/product-detail.component').then(
        (m) => m.ProductDetailComponent,
      ),
  },
  {
    path: 'deleted',
    canActivate: [permissionGuard([ADMIN_PERMISSIONS.catalogRead])],
    title: 'Deleted products · NorthStar Admin',
    data: { scope: 'deleted' },
    loadComponent: () =>
      import('./features/catalog/pages/product-list/product-list.component').then(
        (m) => m.ProductListComponent,
      ),
  },
  {
    path: 'deleted/:id',
    canActivate: [permissionGuard([ADMIN_PERMISSIONS.catalogRead])],
    title: 'Deleted product · NorthStar Admin',
    data: { scope: 'deleted' },
    loadComponent: () =>
      import('./features/catalog/pages/product-detail/product-detail.component').then(
        (m) => m.ProductDetailComponent,
      ),
  },
  {
    path: 'browse',
    title: 'Active catalog · NorthStar Admin',
    data: { scope: 'browse' },
    loadComponent: () =>
      import('./features/catalog/pages/product-list/product-list.component').then(
        (m) => m.ProductListComponent,
      ),
  },
  {
    path: 'browse/:id',
    title: 'Catalog product · NorthStar Admin',
    data: { scope: 'browse' },
    loadComponent: () =>
      import('./features/catalog/pages/product-detail/product-detail.component').then(
        (m) => m.ProductDetailComponent,
      ),
  },
  {
    path: 'brands',
    canActivate: [permissionGuard([ADMIN_PERMISSIONS.catalogRead])],
    title: 'Brands · NorthStar Admin',
    data: { kind: 'brands' },
    loadComponent: () =>
      import('./features/catalog/pages/lookups/lookups.component').then((m) => m.LookupsComponent),
  },
  {
    path: 'categories',
    canActivate: [permissionGuard([ADMIN_PERMISSIONS.catalogRead])],
    title: 'Categories · NorthStar Admin',
    loadComponent: () =>
      import('./features/catalog/pages/categories/categories.component').then(
        (m) => m.CategoriesComponent,
      ),
  },
  {
    path: 'inventory',
    canActivate: [permissionGuard([ADMIN_PERMISSIONS.inventoryRead])],
    title: 'Inventory · NorthStar Admin',
    loadComponent: () =>
      import('./features/inventory/pages/stock-list/stock-list.component').then(
        (m) => m.StockListComponent,
      ),
  },
  {
    path: 'inventory/items/:productId',
    canActivate: [permissionGuard([ADMIN_PERMISSIONS.inventoryRead])],
    title: 'Product stock · NorthStar Admin',
    loadComponent: () =>
      import('./features/inventory/pages/item-stock-detail/item-stock-detail.component').then(
        (m) => m.ItemStockDetailComponent,
      ),
  },
  {
    path: 'inventory/warehouses',
    canActivate: [permissionGuard([ADMIN_PERMISSIONS.inventoryRead])],
    title: 'Warehouses · NorthStar Admin',
    loadComponent: () =>
      import('./features/inventory/pages/warehouses/warehouses.component').then(
        (m) => m.WarehousesComponent,
      ),
  },
  {
    path: 'inventory/movements',
    canActivate: [permissionGuard([ADMIN_PERMISSIONS.inventoryRead])],
    title: 'Inventory movements · NorthStar Admin',
    loadComponent: () =>
      import('./features/inventory/pages/movements/movements.component').then(
        (m) => m.MovementsComponent,
      ),
  },
  {
    path: 'inventory/alerts',
    canActivate: [permissionGuard([ADMIN_PERMISSIONS.inventoryRead])],
    title: 'Stock alerts · NorthStar Admin',
    loadComponent: () =>
      import('./features/inventory/pages/alerts/alerts.component').then((m) => m.AlertsComponent),
  },
  {
    path: 'customers',
    canActivate: [permissionGuard([ADMIN_PERMISSIONS.customersRead])],
    title: 'Customers · NorthStar Admin',
    loadComponent: () =>
      import('./features/customers/pages/customer-list/customer-list.component').then(
        (m) => m.CustomerListComponent,
      ),
  },
  {
    path: 'customers/:id',
    canActivate: [permissionGuard([ADMIN_PERMISSIONS.customersRead])],
    title: 'Customer details · NorthStar Admin',
    loadComponent: () =>
      import('./features/customers/pages/customer-detail/customer-detail.component').then(
        (m) => m.CustomerDetailComponent,
      ),
  },
  {
    path: 'reports/wishlist',
    canActivate: [permissionGuard([ADMIN_PERMISSIONS.reportsWishlistRead])],
    title: 'Wishlist insights · NorthStar Admin',
    loadComponent: () =>
      import('./features/reports/pages/wishlist-insights/wishlist-insights.component').then(
        (m) => m.WishlistInsightsComponent,
      ),
  },
  {
    path: 'reports',
    canActivate: [
      permissionGuard([
        ADMIN_PERMISSIONS.reportsSalesRead,
        ADMIN_PERMISSIONS.reportsOrdersRead,
        ADMIN_PERMISSIONS.reportsCatalogRead,
        ADMIN_PERMISSIONS.reportsInventoryRead,
        ADMIN_PERMISSIONS.reportsCustomersRead,
        ADMIN_PERMISSIONS.reportsRefundsRead,
      ]),
    ],
    title: 'Reports & analytics · NorthStar Admin',
    loadComponent: () =>
      import('./features/reports/pages/reports-hub/reports-hub.component').then(
        (m) => m.ReportsHubComponent,
      ),
  },
  {
    path: 'reports/:report',
    canActivate: [
      permissionGuard([
        ADMIN_PERMISSIONS.reportsSalesRead,
        ADMIN_PERMISSIONS.reportsOrdersRead,
        ADMIN_PERMISSIONS.reportsCatalogRead,
        ADMIN_PERMISSIONS.reportsInventoryRead,
        ADMIN_PERMISSIONS.reportsCustomersRead,
        ADMIN_PERMISSIONS.reportsRefundsRead,
      ]),
    ],
    title: 'Reports & analytics · NorthStar Admin',
    loadComponent: () =>
      import('./features/reports/pages/reports-hub/reports-hub.component').then(
        (m) => m.ReportsHubComponent,
      ),
  },
  {
    path: 'administration/staff',
    canActivate: [permissionGuard([ADMIN_PERMISSIONS.staffRead])],
    title: 'Staff & roles · NorthStar Admin',
    loadComponent: () =>
      import('./features/administration/pages/staff-list/staff-list.component').then(
        (m) => m.StaffListComponent,
      ),
  },
  {
    path: 'administration/staff/:id',
    canActivate: [permissionGuard([ADMIN_PERMISSIONS.staffRead])],
    title: 'Staff profile · NorthStar Admin',
    loadComponent: () =>
      import('./features/administration/pages/staff-detail/staff-detail.component').then(
        (m) => m.StaffDetailComponent,
      ),
  },
  {
    path: 'administration/audit',
    canActivate: [permissionGuard([ADMIN_PERMISSIONS.auditRead])],
    title: 'Audit log · NorthStar Admin',
    loadComponent: () =>
      import('./features/administration/pages/audit-log/audit-log.component').then(
        (m) => m.AuditLogComponent,
      ),
  },
  {
    path: 'connection',
    canActivate: [permissionGuard([ADMIN_PERMISSIONS.dashboardView])],
    title: 'System health · NorthStar Admin',
    loadComponent: () =>
      import('./features/catalog/pages/connection.component').then((m) => m.ConnectionComponent),
  },
  {
    path: '**',
    title: 'Page not found · NorthStar Admin',
    loadComponent: () => import('./shared/not-found.component').then((m) => m.NotFoundComponent),
  },
];
