import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  inject,
  input,
  output,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import {
  FormControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { BehaviorSubject, forkJoin, switchMap } from 'rxjs';
import { ApiFailure } from '../../../core/http/api-error';
import { ApiErrorComponent } from '../../../shared/api-error.component';
import { FieldErrorComponent } from '../../../shared/field-error.component';
import {
  MAX_SAFE_PRICE,
  money,
  pricePair,
  requiredText,
  sku,
} from '../../../shared/form-validation';
import { loadState } from '../../../shared/load-state';
import { CatalogApiService } from '../data-access/catalog-api.service';
import { ProductDetails, ProductInput } from '../data-access/catalog.models';

@Component({
  selector: 'app-product-form',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, FieldErrorComponent, ApiErrorComponent],
  templateUrl: './product-form.component.html',
})
export class ProductFormComponent {
  readonly product = input<ProductDetails | null>(null);
  readonly busy = input(false);
  readonly blocked = input(false);
  readonly failure = input<ApiFailure | null>(null);
  readonly save = output<ProductInput>();
  readonly dirty = output<boolean>();
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(CatalogApiService);
  private readonly refresh = new BehaviorSubject(0);
  readonly maxPrice = MAX_SAFE_PRICE;
  readonly form = this.fb.group(
    {
      name: ['', [requiredText, Validators.maxLength(200)]],
      description: ['', Validators.maxLength(2000)],
      sku: ['', sku],
      basePrice: new FormControl<number | null>(null, [Validators.required, money]),
      discountPrice: new FormControl<number | null>(null, money),
      isFeatured: false,
      brandId: '',
      categoryId: '',
    },
    { validators: pricePair },
  );
  readonly lookups = toSignal(
    this.refresh.pipe(
      switchMap(() =>
        loadState(forkJoin({ brands: this.api.brands(), categories: this.api.categories() })),
      ),
    ),
  );
  constructor() {
    effect(() => {
      const product = this.product();
      if (product)
        this.form.reset({
          ...product,
          brandId: product.brandId ?? '',
          categoryId: product.categoryId ?? '',
        });
    });
    effect(() => {
      const failure = this.failure();
      if (failure)
        for (const issue of failure.issues) {
          const control = issue.field ? this.form.get(issue.field) : null;
          if (control) {
            control.setErrors({ ...control.errors, server: issue.message });
            control.markAsTouched();
          }
        }
    });
    this.form.events
      .pipe(takeUntilDestroyed(inject(DestroyRef)))
      .subscribe(() => this.dirty.emit(this.form.dirty));
  }
  reloadLookups(): void {
    this.refresh.next(this.refresh.value + 1);
  }
  submit(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.busy()) return;
    const value = this.form.getRawValue();
    if (value.basePrice === null) return;
    this.save.emit({
      ...value,
      name: value.name.trim(),
      sku: value.sku.trim().toUpperCase(),
      description: value.description.trim() || null,
      basePrice: value.basePrice,
      brandId: value.brandId || null,
      categoryId: value.categoryId || null,
    });
  }
}
