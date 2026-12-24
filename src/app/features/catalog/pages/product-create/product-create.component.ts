import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { ApiFailure, apiFailure } from '../../../../core/http/api-error';
import { ApiErrorComponent } from '../../../../shared/api-error.component';
import { ProductFormComponent } from '../../components/product-form.component';
import { CatalogApiService } from '../../data-access/catalog-api.service';
import { ProductInput } from '../../data-access/catalog.models';

@Component({
  selector: 'app-product-create',
  standalone: true,
  imports: [RouterLink, ProductFormComponent, ApiErrorComponent],
  templateUrl: './product-create.component.html',
  styleUrl: './product-create.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductCreateComponent {
  private readonly api = inject(CatalogApiService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  readonly busy = signal(false);
  readonly failure = signal<ApiFailure | null>(null);
  readonly hasUnsaved = signal(false);
  save(input: ProductInput): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.failure.set(null);
    this.api
      .create(input)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.busy.set(false)),
      )
      .subscribe({
        next: (result) => {
          this.hasUnsaved.set(false);
          void this.router.navigate(['/products', result.productId], {
            state: { notice: 'Product created.' },
          });
        },
        error: (error: unknown) => this.failure.set(apiFailure(error)),
      });
  }
}
