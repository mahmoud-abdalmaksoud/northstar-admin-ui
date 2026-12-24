import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ApiErrorComponent } from '../../../../shared/api-error.component';
import { ConfirmService } from '../../../../shared/confirm.service';
import { ProductFormComponent } from '../../components/product-form.component';
import { VariantsComponent } from '../../components/variants.component';
import { ImagesComponent } from '../../components/images.component';
import { ReviewsComponent } from '../../components/reviews.component';
import { ProductInput } from '../../data-access/catalog.models';
import { ProductSessionService } from '../../data-access/product-session.service';

@Component({
  selector: 'app-product-detail',
  standalone: true,
  imports: [
    RouterLink,
    DatePipe,
    DecimalPipe,
    ApiErrorComponent,
    ProductFormComponent,
    VariantsComponent,
    ImagesComponent,
    ReviewsComponent,
  ],
  providers: [ProductSessionService],
  templateUrl: './product-detail.component.html',
  styleUrl: './product-detail.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductDetailComponent {
  readonly session = inject(ProductSessionService);
  private readonly confirm = inject(ConfirmService);
  private readonly router = inject(Router);
  readonly baseRoute = computed(() =>
    this.session.scope() === 'deleted'
      ? '/deleted'
      : this.session.scope() === 'browse'
        ? '/browse'
        : '/products',
  );
  constructor() {
    const notice: unknown = this.router.getCurrentNavigation()?.extras.state?.['notice'];
    if (typeof notice === 'string') this.session.notice.set(notice);
  }
  readonly hasUnsaved = this.session.hasUnsaved;
  save(input: ProductInput): void {
    void this.session.run(
      (id, version) => this.session.api.update(id, version, input),
      'Product details saved.',
      undefined,
      'details',
    );
  }
  status(isActive: boolean): void {
    this.session.run(
      (id, version) => this.session.api.status(id, version, isActive),
      isActive ? 'Product activated.' : 'Product deactivated.',
    );
  }
  async remove(): Promise<void> {
    if (
      await this.confirm.ask(
        'Move product to deleted?',
        'The product will be deactivated. Variants, images, reviews, and SKUs are retained, and the product can be restored.',
        'Delete product',
      )
    ) {
      this.session.run(
        (id, version) => this.session.api.delete(id, version),
        'Product deleted.',
        () => {
          void this.router.navigate(['/deleted']);
        },
      );
    }
  }
  restore(): void {
    this.session.run(
      (id, version) => this.session.api.restore(id, version),
      'Product restored.',
      () => {
        const state = this.session.state();
        if (state.status === 'success')
          void this.router.navigate(['/products', state.data.id], {
            state: { notice: 'Product restored. It remains inactive until you activate it.' },
          });
      },
    );
  }
}
