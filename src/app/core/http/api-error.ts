import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { catchError, throwError } from 'rxjs';

export interface ApiIssue {
  code: string;
  message: string;
  field: string | null;
}

export class ApiFailure extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly issues: ApiIssue[] = [],
    public readonly traceId?: string,
  ) {
    super(message);
  }

  hasCode(code: string): boolean {
    return this.issues.some((issue) => issue.code === code);
  }
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function apiFailure(error: unknown): ApiFailure {
  if (error instanceof ApiFailure) return error;
  if (!(error instanceof HttpErrorResponse))
    return new ApiFailure(0, 'The request could not be completed. Please reload and try again.');
  const body: unknown = error.error;
  const issues: ApiIssue[] =
    record(body) && Array.isArray(body['errors'])
      ? body['errors']
          .filter(record)
          .filter((item) => typeof item['message'] === 'string')
          .map((item) => ({
            code: typeof item['code'] === 'string' ? item['code'] : 'http.error',
            message: String(item['message']),
            field: typeof item['field'] === 'string' ? item['field'] : null,
          }))
      : [];

  const firstSpecific = issues.length === 1 && !issues[0].field ? issues[0].message : null;
  const messages: Record<number, string> = {
    0: 'Cannot reach the NorthStar API. Check your connection and the backend server.',
    200: 'The server returned an unexpected response. Check the API connection and restart the UI server.',
    400: 'Some values need attention. Review the messages below.',
    401: firstSpecific ?? 'Your staff session is missing or expired. Sign in to continue.',
    403: firstSpecific ?? 'You do not have permission to perform this action.',
    404: firstSpecific ?? 'The requested record could not be found.',
    409: firstSpecific ?? 'This change conflicts with the current state. Review the details below.',
    412: 'This record changed since you opened it. Reload the latest version before saving again.',
    428: 'The record version is missing. Reload before saving.',
    429: 'Too many requests. Wait a moment before trying again.',
    503:
      firstSpecific ??
      'The service is temporarily unavailable. Check system health or try again later.',
  };

  return new ApiFailure(
    error.status,
    messages[error.status] ?? 'The server could not complete the request. Try again later.',
    issues,
    record(body) && typeof body['traceId'] === 'string' ? body['traceId'] : undefined,
  );
}

export const describeError = apiFailure;

export const apiErrorInterceptor: HttpInterceptorFn = (request, next) =>
  next(request).pipe(catchError((error: unknown) => throwError(() => apiFailure(error))));
