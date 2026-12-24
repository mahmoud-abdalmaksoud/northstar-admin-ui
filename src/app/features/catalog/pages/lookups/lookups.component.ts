import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { BehaviorSubject, combineLatest, finalize, map, switchMap } from 'rxjs';
import { CatalogApiService } from '../../data-access/catalog-api.service';
import { Brand, Category, LookupKind } from '../../data-access/catalog.models';
import { ApiFailure, apiFailure } from '../../../../core/http/api-error';
import { ApiErrorComponent } from '../../../../shared/api-error.component';
import { FieldErrorComponent } from '../../../../shared/field-error.component';
import { requiredText } from '../../../../shared/form-validation';
import { loadState } from '../../../../shared/load-state';

@Component({
  selector: 'app-lookups',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, ApiErrorComponent, FieldErrorComponent],
  templateUrl: './lookups.component.html',
  styleUrl: './lookups.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LookupsComponent {
  private readonly api = inject(CatalogApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly refresh = new BehaviorSubject(0);
  readonly kind = toSignal(this.route.data.pipe(map((data) => data['kind'] as LookupKind)), {
    initialValue: 'brands',
  });
  readonly label = computed(() => (this.kind() === 'brands' ? 'Brand' : 'Category'));
  readonly title = computed(() => (this.kind() === 'brands' ? 'Brands' : 'Categories'));
  readonly form = inject(NonNullableFormBuilder).group({
    name: ['', [requiredText, Validators.maxLength(200)]],
  });
  readonly busy = signal(false);
  readonly failure = signal<ApiFailure | null>(null);
  readonly notice = signal('');
  readonly state = toSignal(
    combineLatest([this.route.data, this.refresh]).pipe(
      switchMap(() =>
        loadState<Brand[] | Category[]>(
          this.kind() === 'brands' ? this.api.brands() : this.api.categories(),
        ),
      ),
    ),
  );
  reload(): void {
    this.refresh.next(this.refresh.value + 1);
  }
  parent(item: Brand | Category): string | null {
    return 'parentCategoryId' in item ? item.parentCategoryId : null;
  }
  save(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.busy()) return;
    this.busy.set(true);
    this.failure.set(null);
    this.notice.set('');
    this.api
      .createLookup(this.kind(), this.form.getRawValue().name.trim())
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.busy.set(false)),
      )
      .subscribe({
        next: (value) => {
          this.notice.set(`${this.label()} “${value.name}” created.`);
          this.form.reset();
          this.reload();
        },
        error: (error: unknown) => this.failure.set(apiFailure(error)),
      });
  }
}
