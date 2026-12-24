import { Observable, catchError, map, of, startWith } from 'rxjs';
import { ApiFailure, apiFailure } from '../core/http/api-error';
export type LoadState<T> =
  { status: 'loading' } | { status: 'error'; error: ApiFailure } | { status: 'success'; data: T };
export function loadState<T>(source: Observable<T>): Observable<LoadState<T>> {
  return source.pipe(
    map((data): LoadState<T> => ({ status: 'success', data })),
    catchError((error: unknown) => of<LoadState<T>>({ status: 'error', error: apiFailure(error) })),
    startWith<LoadState<T>>({ status: 'loading' }),
  );
}
