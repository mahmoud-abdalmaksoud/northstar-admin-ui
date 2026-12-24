import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { API_CONFIG } from '../configuration/api-config';
import {
  AdminPermission,
  StaffCurrentSession,
  StaffLoginChallenge,
  StaffMfaEnrollment,
  StaffPublicAuthResponse,
} from './staff-auth.models';

export interface StepUpRequest {
  title: string;
  description: string;
}

@Injectable({ providedIn: 'root' })
export class StaffAuthService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(API_CONFIG);
  private readonly router = inject(Router);

  // Access token is kept strictly in memory — never in localStorage or sessionStorage.
  private readonly accessToken = signal<string | null>(null);
  private readonly sessionState = signal<StaffCurrentSession | null>(null);
  private readonly initializedState = signal(false);
  private readonly pendingChallengeState = signal<StaffLoginChallenge | null>(null);
  private readonly pendingStepUpState = signal<StepUpRequest | null>(null);

  private initPromise: Promise<boolean> | null = null;
  private refreshPromise: Promise<boolean> | null = null;
  private stepUpResolver: ((verified: boolean) => void) | null = null;

  readonly session = this.sessionState.asReadonly();
  readonly initialized = this.initializedState.asReadonly();
  readonly pendingChallenge = this.pendingChallengeState.asReadonly();
  readonly pendingStepUp = this.pendingStepUpState.asReadonly();
  readonly isAuthenticated = computed(
    () => this.accessToken() !== null && this.sessionState() !== null,
  );
  readonly displayName = computed(() => this.sessionState()?.displayName ?? '');
  readonly roles = computed(() => this.sessionState()?.roles ?? []);
  readonly permissions = computed(() => new Set(this.sessionState()?.permissions ?? []));

  private get authBaseUrl(): string {
    return `${this.config.apiBaseUrl}/admin/auth`;
  }

  currentAccessToken(): string | null {
    return this.accessToken();
  }

  hasPermission(permission: AdminPermission): boolean {
    return this.permissions().has(permission);
  }

  hasAnyPermission(required: readonly AdminPermission[]): boolean {
    const granted = this.permissions();
    return required.some((p) => granted.has(p));
  }

  hasFreshMfa(windowMinutes = 5): boolean {
    const s = this.sessionState();
    if (!s) return false;
    const verifiedMs = Date.parse(s.mfaVerifiedAtUtc);
    if (Number.isNaN(verifiedMs)) return false;
    return Date.now() - verifiedMs <= windowMinutes * 60_000;
  }

  async initialize(): Promise<boolean> {
    if (this.initializedState()) {
      return this.isAuthenticated();
    }
    if (this.initPromise) {
      return this.initPromise;
    }

    this.initPromise = this.refresh()
      .catch(() => false)
      .finally(() => {
        this.initializedState.set(true);
        this.initPromise = null;
      });
    return this.initPromise;
  }

  async login(email: string, password: string): Promise<StaffLoginChallenge> {
    const challenge = await firstValueFrom(
      this.http.post<StaffLoginChallenge>(
        `${this.authBaseUrl}/login`,
        { email, password },
        { withCredentials: true },
      ),
    );
    if (challenge.auth) {
      this.pendingChallengeState.set(null);
      this.applyAuthResponse(challenge.auth);
    } else {
      this.pendingChallengeState.set(challenge);
    }
    return challenge;
  }

  async acceptInvitation(
    token: string,
    password: string,
    displayName?: string,
  ): Promise<StaffLoginChallenge> {
    const challenge = await firstValueFrom(
      this.http.post<StaffLoginChallenge>(
        `${this.authBaseUrl}/invitations/accept`,
        { token, password, displayName: displayName || null },
        { withCredentials: true },
      ),
    );
    this.pendingChallengeState.set(challenge);
    return challenge;
  }

  async beginMfaEnrollment(challengeId: string): Promise<StaffMfaEnrollment> {
    return firstValueFrom(
      this.http.post<StaffMfaEnrollment>(
        `${this.authBaseUrl}/mfa/enroll/begin`,
        { challengeId },
        { withCredentials: true },
      ),
    );
  }

  async confirmMfaEnrollment(challengeId: string, code: string): Promise<StaffPublicAuthResponse> {
    const response = await firstValueFrom(
      this.http.post<StaffPublicAuthResponse>(
        `${this.authBaseUrl}/mfa/enroll/confirm`,
        { challengeId, code },
        { withCredentials: true },
      ),
    );
    this.applyAuthResponse(response);
    this.pendingChallengeState.set(null);
    return response;
  }

  async verifyMfa(challengeId: string, code: string): Promise<StaffPublicAuthResponse> {
    const response = await firstValueFrom(
      this.http.post<StaffPublicAuthResponse>(
        `${this.authBaseUrl}/mfa/verify`,
        { challengeId, code },
        { withCredentials: true },
      ),
    );
    this.applyAuthResponse(response);
    this.pendingChallengeState.set(null);
    return response;
  }

  async refresh(): Promise<boolean> {
    if (this.refreshPromise) {
      return this.refreshPromise;
    }

    const xsrf = this.readXsrfCookie();
    if (!xsrf) {
      this.clearSession();
      return false;
    }

    const headers = new HttpHeaders({
      'X-Requested-With': 'XMLHttpRequest',
      'X-XSRF-TOKEN': xsrf,
    });

    this.refreshPromise = firstValueFrom(
      this.http.post<StaffPublicAuthResponse>(
        `${this.authBaseUrl}/refresh`,
        {},
        { headers, withCredentials: true },
      ),
    )
      .then((response) => {
        this.applyAuthResponse(response);
        return true;
      })
      .catch(() => {
        this.clearSession();
        return false;
      })
      .finally(() => {
        this.refreshPromise = null;
      });

    return this.refreshPromise;
  }

  async stepUpMfa(code: string): Promise<StaffPublicAuthResponse> {
    const response = await firstValueFrom(
      this.http.post<StaffPublicAuthResponse>(
        `${this.authBaseUrl}/step-up`,
        { code },
        { withCredentials: true },
      ),
    );
    this.applyAuthResponse(response);
    return response;
  }

  requestStepUp(
    title = 'Confirm your identity',
    description = 'Enter a fresh 6-digit authenticator code to authorize this sensitive operation.',
  ): Promise<boolean> {
    if (this.sessionState()?.mfaRequired === false || this.hasFreshMfa()) {
      return Promise.resolve(true);
    }
    this.pendingStepUpState.set({ title, description });
    return new Promise<boolean>((resolve) => {
      this.stepUpResolver = resolve;
    });
  }

  completeStepUp(verified: boolean): void {
    this.pendingStepUpState.set(null);
    this.stepUpResolver?.(verified);
    this.stepUpResolver = null;
  }

  async logout(): Promise<void> {
    try {
      if (this.accessToken()) {
        await firstValueFrom(
          this.http.post(`${this.authBaseUrl}/logout`, {}, { withCredentials: true }),
        );
      }
    } catch {
      // Clear local session regardless of transport error.
    } finally {
      this.clearSession();
      void this.router.navigate(['/sign-in']);
    }
  }

  async logoutAll(): Promise<void> {
    try {
      if (this.accessToken()) {
        await firstValueFrom(
          this.http.post(`${this.authBaseUrl}/logout-all`, {}, { withCredentials: true }),
        );
      }
    } finally {
      this.clearSession();
      void this.router.navigate(['/sign-in']);
    }
  }

  clearSession(): void {
    this.accessToken.set(null);
    this.sessionState.set(null);
    this.pendingChallengeState.set(null);
  }

  private applyAuthResponse(response: StaffPublicAuthResponse): void {
    this.accessToken.set(response.accessToken);
    this.sessionState.set(response.session);
    this.initializedState.set(true);
  }

  private readXsrfCookie(): string | null {
    if (typeof document === 'undefined' || !document.cookie) return null;
    const prefix = 'ns_staff_xsrf=';
    for (const part of document.cookie.split(';')) {
      const trimmed = part.trim();
      if (trimmed.startsWith(prefix)) {
        return decodeURIComponent(trimmed.slice(prefix.length));
      }
    }
    return null;
  }
}
