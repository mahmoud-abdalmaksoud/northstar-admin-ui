import { DestroyRef, Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { AbstractControl } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import {
  BehaviorSubject,
  Observable,
  catchError,
  combineLatest,
  finalize,
  map,
  of,
  startWith,
  switchMap,
} from 'rxjs';
import { ApiFailure, apiFailure } from '../../../core/http/api-error';
import { ConfirmService } from '../../../shared/confirm.service';
import { CatalogApiService } from './catalog-api.service';
import { CatalogScope, Mutation, ProductDetails } from './catalog.models';
import { LoadState } from '../../../shared/load-state';

@Injectable()
export class ProductSessionService {
  readonly api = inject(CatalogApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly confirm = inject(ConfirmService);
  private readonly reloadRequest = new BehaviorSubject(0);
  readonly state = signal<LoadState<ProductDetails>>({ status: 'loading' });
  readonly busy = signal(false);
  readonly failure = signal<ApiFailure | null>(null);
  readonly notice = signal('');
  readonly scope = signal<CatalogScope>('admin');
  readonly revision = signal(0);
  readonly dirty = signal(false);
  private readonly drafts = signal<ReadonlySet<string>>(new Set());
  readonly hasUnsaved = computed(() => this.dirty() || this.drafts().size > 0);
  readonly blocked = computed(
    () =>
      this.busy() ||
      this.failure()?.status === 412 ||
      this.failure()?.status === 428 ||
      this.failure()?.status === 0 ||
      (this.failure()?.status ?? 0) >= 500,
  );
  private version = '';
  private id = '';
  constructor() {
    combineLatest([this.route.paramMap, this.route.data, this.reloadRequest])
      .pipe(
        switchMap(([params, data]) => {
          this.id = params.get('id') ?? '';
          this.scope.set(data['scope'] as CatalogScope);
          return this.api.details(this.scope(), this.id).pipe(
            map((product): LoadState<ProductDetails> => {
              this.version = product.version;
              return { status: 'success', data: product };
            }),
            catchError((error: unknown) =>
              of<LoadState<ProductDetails>>({ status: 'error', error: apiFailure(error) }),
            ),
            startWith<LoadState<ProductDetails>>({ status: 'loading' }),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((state) => this.state.set(state));
  }
  watchDraft(key: string, form: AbstractControl, active: () => boolean): void {
    const update = (): void => this.setDraft(key, active() && form.dirty);
    effect(
      () => {
        active();
        untracked(update);
      },
      { allowSignalWrites: true },
    );
    form.events.pipe(takeUntilDestroyed()).subscribe(update);
    inject(DestroyRef).onDestroy(() => this.setDraft(key, false));
  }
  private setDraft(key: string, dirty: boolean): void {
    this.drafts.update((values) => {
      if (values.has(key) === dirty) return values;
      const next = new Set(values);
      if (dirty) next.add(key);
      else next.delete(key);
      return next;
    });
  }
  reload(): void {
    if (!this.busy()) {
      this.dirty.set(false);
      this.drafts.set(new Set());
      this.failure.set(null);
      this.reloadRequest.next(this.reloadRequest.value + 1);
    }
  }
  async run(
    operation: (id: string, version: string) => Observable<Mutation>,
    message: string,
    onSuccess?: () => void,
    savingDraft?: string,
  ): Promise<void> {
    if (this.blocked() || this.scope() === 'browse' || this.state().status !== 'success') return;
    const otherEdits =
      (this.dirty() && savingDraft !== 'details') ||
      [...this.drafts()].some((key) => key !== savingDraft);
    if (
      otherEdits &&
      !(await this.confirm.ask(
        'Discard other unsaved edits?',
        'This operation reloads the product. Save your other edits first, or discard them to continue.',
        'Discard edits',
      ))
    )
      return;
    if (this.blocked()) return;
    this.busy.set(true);
    this.failure.set(null);
    this.notice.set('');
    operation(this.id, this.version)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.busy.set(false)),
      )
      .subscribe({
        next: (result) => {
          this.version = result.version;
          this.dirty.set(false);
          this.drafts.set(new Set());
          this.notice.set(message);
          this.revision.update((value) => value + 1);
          if (onSuccess) onSuccess();
          else this.reloadRequest.next(this.reloadRequest.value + 1);
        },
        error: (error: unknown) => this.failure.set(apiFailure(error)),
      });
  }
}
