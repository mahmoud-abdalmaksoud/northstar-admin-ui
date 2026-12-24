export const ADMIN_PERMISSIONS = {
  dashboardView: 'dashboard.view',
  ordersRead: 'orders.read',
  ordersManage: 'orders.manage',
  ordersRefund: 'orders.refund',
  catalogRead: 'catalog.read',
  catalogManage: 'catalog.manage',
  inventoryRead: 'inventory.read',
  inventoryManage: 'inventory.manage',
  inventoryReservationsManage: 'inventory.reservations.manage',
  customersRead: 'customers.read',
  customersManage: 'customers.manage',
  reportsSalesRead: 'reports.sales.read',
  reportsOrdersRead: 'reports.orders.read',
  reportsCatalogRead: 'reports.catalog.read',
  reportsInventoryRead: 'reports.inventory.read',
  reportsCustomersRead: 'reports.customers.read',
  reportsRefundsRead: 'reports.refunds.read',
  reportsWishlistRead: 'reports.wishlist.read',
  reportsExport: 'reports.export',
  staffRead: 'staff.read',
  staffManage: 'staff.manage',
  auditRead: 'audit.read',
  auditExport: 'audit.export',
  systemHealthRead: 'system.health.read',
} as const;

export type AdminPermission = (typeof ADMIN_PERMISSIONS)[keyof typeof ADMIN_PERMISSIONS];

export type StaffRole =
  | 'SuperAdmin'
  | 'OrderManager'
  | 'ProductManager'
  | 'InventoryManager'
  | 'CustomerSupport'
  | 'AnalyticsViewer';

export interface StaffLoginChallenge {
  challengeId: string;
  purpose: 'MfaVerify' | 'MfaEnroll' | 'Completed';
  expiresAtUtc: string;
  displayName: string;
  email: string;
  auth?: StaffPublicAuthResponse | null;
}

export interface StaffMfaEnrollment {
  challengeId: string;
  manualSecret: string;
  otpAuthUri: string;
  expiresAtUtc: string;
}

export interface StaffCurrentSession {
  staffId: string;
  userId: string;
  email: string;
  displayName: string;
  roles: string[];
  permissions: string[];
  sessionId: string;
  permissionVersion: number;
  mfaVerifiedAtUtc: string;
  idleExpiresAtUtc: string;
  absoluteExpiresAtUtc: string;
  mfaRequired?: boolean;
}

export interface StaffPublicAuthResponse {
  accessToken: string;
  accessTokenExpiresAtUtc: string;
  session: StaffCurrentSession;
  recoveryCodes?: string[] | null;
}

export function sanitizeReturnUrl(raw: string | null | undefined, fallback = '/dashboard'): string {
  if (!raw) return fallback;
  const trimmed = raw.trim();
  if (
    !trimmed.startsWith('/') ||
    trimmed.startsWith('//') ||
    trimmed.startsWith('/sign-in') ||
    trimmed.includes('://')
  ) {
    return fallback;
  }
  return trimmed;
}
