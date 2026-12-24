import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { API_CONFIG } from '../../../core/configuration/api-config';

export interface StaffSummary {
  id: string;
  userId: string;
  email: string;
  displayName: string;
  status: string;
  mfaEnrolled: boolean;
  permissionVersion: number;
  roles: readonly string[];
  createdAtUtc: string;
  lastActiveAtUtc: string | null;
}

export interface StaffInvitation {
  id: string;
  email: string;
  displayName: string;
  roles: readonly string[];
  invitedByUserId: string;
  createdAtUtc: string;
  expiresAtUtc: string;
  acceptedAtUtc: string | null;
  revokedAtUtc: string | null;
  status: string;
  plainInviteToken?: string | null;
}

export interface StaffSessionSummary {
  id: string;
  createdAtUtc: string;
  lastActivityAtUtc: string;
  mfaVerifiedAtUtc: string;
  absoluteExpiresAtUtc: string;
  revokedAtUtc: string | null;
  revocationReason: string | null;
  ipAddress: string | null;
  userAgent: string | null;
}

export interface StaffDetail {
  id: string;
  userId: string;
  email: string;
  displayName: string;
  status: string;
  mfaEnrolled: boolean;
  permissionVersion: number;
  roles: readonly string[];
  permissions: readonly string[];
  createdAtUtc: string;
  updatedAtUtc: string;
  suspendedAtUtc: string | null;
  suspendedBy: string | null;
  suspensionReason: string | null;
  sessions: readonly StaffSessionSummary[];
}

export interface StaffPagedResult {
  items: readonly StaffSummary[];
  pendingInvitations: readonly StaffInvitation[];
  page: number;
  pageSize: number;
  totalCount: number;
}

export interface StaffRoleDefinition {
  role: string;
  permissions: readonly string[];
}

export interface AuditEventDto {
  id: string;
  occurredAtUtc: string;
  actorId: string;
  actorDisplayName: string | null;
  staffSessionId: string | null;
  action: string;
  entityType: string;
  entityId: string;
  result: string;
  reason: string | null;
  traceId: string | null;
  operationId: string | null;
  ipAddress: string | null;
  beforeJson: string | null;
  afterJson: string | null;
}

export interface AuditPagedResult {
  items: readonly AuditEventDto[];
  page: number;
  pageSize: number;
  totalCount: number;
}

export interface ModuleHealthStatus {
  module: string;
  status: string;
  summary: string;
}

export interface AdminSystemReadiness {
  checkedAtUtc: string;
  overallStatus: string;
  storeCurrency: string;
  storeTimeZoneId: string;
  authoritativeInventoryAvailabilityEnabled: boolean;
  lastPaymentReconciliationAtUtc: string | null;
  paymentReconciliationStatus: string;
  openPaymentExceptions: number;
  unmappedInventorySkus: number;
  pendingOrderFollowUps: number;
  modules: readonly ModuleHealthStatus[];
}

@Injectable({ providedIn: 'root' })
export class AdministrationApiService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(API_CONFIG);

  private get staffUrl(): string {
    return `${this.config.apiBaseUrl}/admin/staff`;
  }

  private get auditUrl(): string {
    return `${this.config.apiBaseUrl}/admin/audit`;
  }

  listStaff(query: {
    search?: string;
    role?: string;
    status?: string;
    page?: number;
    pageSize?: number;
  }): Promise<StaffPagedResult> {
    let params = new HttpParams()
      .set('page', String(query.page ?? 1))
      .set('pageSize', String(query.pageSize ?? 25));
    if (query.search?.trim()) params = params.set('search', query.search.trim());
    if (query.role) params = params.set('role', query.role);
    if (query.status) params = params.set('status', query.status);
    return firstValueFrom(this.http.get<StaffPagedResult>(this.staffUrl, { params }));
  }

  getRoles(): Promise<readonly StaffRoleDefinition[]> {
    return firstValueFrom(this.http.get<readonly StaffRoleDefinition[]>(`${this.staffUrl}/roles`));
  }

  getStaffById(id: string): Promise<StaffDetail> {
    return firstValueFrom(this.http.get<StaffDetail>(`${this.staffUrl}/${id}`));
  }

  createInvitation(payload: {
    email: string;
    displayName: string;
    roles: readonly string[];
  }): Promise<StaffInvitation> {
    return firstValueFrom(this.http.post<StaffInvitation>(`${this.staffUrl}/invitations`, payload));
  }

  resendInvitation(invitationId: string): Promise<StaffInvitation> {
    return firstValueFrom(
      this.http.post<StaffInvitation>(`${this.staffUrl}/invitations/${invitationId}/resend`, {}),
    );
  }

  revokeInvitation(invitationId: string, reason: string): Promise<void> {
    return firstValueFrom(
      this.http.post<void>(`${this.staffUrl}/invitations/${invitationId}/revoke`, { reason }),
    );
  }

  updateRoles(staffId: string, roles: readonly string[], reason: string): Promise<StaffDetail> {
    return firstValueFrom(
      this.http.put<StaffDetail>(`${this.staffUrl}/${staffId}/roles`, { roles, reason }),
    );
  }

  suspendStaff(staffId: string, reason: string): Promise<StaffDetail> {
    return firstValueFrom(
      this.http.post<StaffDetail>(`${this.staffUrl}/${staffId}/suspend`, { reason }),
    );
  }

  reactivateStaff(staffId: string, reason: string): Promise<StaffDetail> {
    return firstValueFrom(
      this.http.post<StaffDetail>(`${this.staffUrl}/${staffId}/reactivate`, { reason }),
    );
  }

  revokeAllSessions(staffId: string, reason: string): Promise<void> {
    return firstValueFrom(
      this.http.post<void>(`${this.staffUrl}/${staffId}/revoke-sessions`, { reason }),
    );
  }

  searchAudit(query: {
    action?: string;
    entityType?: string;
    actorId?: string;
    result?: string;
    fromUtc?: string;
    toUtc?: string;
    page?: number;
    pageSize?: number;
  }): Promise<AuditPagedResult> {
    let params = new HttpParams()
      .set('page', String(query.page ?? 1))
      .set('pageSize', String(query.pageSize ?? 25));
    if (query.action?.trim()) params = params.set('action', query.action.trim());
    if (query.entityType?.trim()) params = params.set('entityType', query.entityType.trim());
    if (query.actorId?.trim()) params = params.set('actorId', query.actorId.trim());
    if (query.result?.trim()) params = params.set('result', query.result.trim());
    if (query.fromUtc) params = params.set('fromUtc', query.fromUtc);
    if (query.toUtc) params = params.set('toUtc', query.toUtc);
    return firstValueFrom(this.http.get<AuditPagedResult>(this.auditUrl, { params }));
  }

  async exportAuditCsv(query: {
    action?: string;
    entityType?: string;
    actorId?: string;
    result?: string;
    fromUtc?: string;
    toUtc?: string;
  }): Promise<void> {
    let params = new HttpParams();
    if (query.action?.trim()) params = params.set('action', query.action.trim());
    if (query.entityType?.trim()) params = params.set('entityType', query.entityType.trim());
    if (query.actorId?.trim()) params = params.set('actorId', query.actorId.trim());
    if (query.result?.trim()) params = params.set('result', query.result.trim());
    if (query.fromUtc) params = params.set('fromUtc', query.fromUtc);
    if (query.toUtc) params = params.set('toUtc', query.toUtc);
    const blob = await firstValueFrom(
      this.http.get(`${this.auditUrl}/export`, { params, responseType: 'blob' }),
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `northstar-audit-log.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  getSystemReadiness(): Promise<AdminSystemReadiness> {
    return firstValueFrom(
      this.http.get<AdminSystemReadiness>(`${this.config.apiBaseUrl}/admin/system/readiness`),
    );
  }
}
