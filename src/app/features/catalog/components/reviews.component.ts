import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { BehaviorSubject, combineLatest, switchMap } from 'rxjs';
import { ApiErrorComponent } from '../../../shared/api-error.component';
import { ConfirmService } from '../../../shared/confirm.service';
import { FieldErrorComponent } from '../../../shared/field-error.component';
import { integer, requiredText } from '../../../shared/form-validation';
import { loadState } from '../../../shared/load-state';
import { ProductDetails, Review } from '../data-access/catalog.models';
import { ProductSessionService } from '../data-access/product-session.service';

@Component({
  selector: 'app-reviews',
  standalone: true,
  imports: [DatePipe, DecimalPipe, ReactiveFormsModule, ApiErrorComponent, FieldErrorComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './reviews.component.html',
})
export class ReviewsComponent {
  readonly product = input.required<ProductDetails>();
  readonly session = inject(ProductSessionService);
  private readonly confirm = inject(ConfirmService);
  private readonly page = new BehaviorSubject(1);
  private readonly refresh = new BehaviorSubject(0);
  readonly open = signal(false);
  readonly form = inject(NonNullableFormBuilder).group({
    userId: ['', requiredText],
    rating: [5, [Validators.required, integer, Validators.min(1), Validators.max(5)]],
    comment: ['', Validators.maxLength(500)],
  });
  constructor() {
    this.session.watchDraft('review', this.form, () => this.open());
  }
  readonly state = toSignal(
    combineLatest([toObservable(this.product), this.page, this.refresh]).pipe(
      switchMap(([product, page]) =>
        loadState(this.session.api.reviews(this.session.scope(), product.id, page)),
      ),
    ),
  );
  reload(): void {
    this.refresh.next(this.refresh.value + 1);
  }
  changePage(page: number): void {
    this.page.next(page);
  }
  add(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const value = this.form.getRawValue();
    this.session.run(
      (id, version) =>
        this.session.api.addReview(id, version, {
          ...value,
          userId: value.userId.trim(),
          comment: value.comment.trim() || null,
        }),
      'Review added.',
      undefined,
      'review',
    );
  }
  async remove(review: Review): Promise<void> {
    if (
      await this.confirm.ask(
        'Remove review?',
        'This permanently removes the review and updates the product rating.',
        'Remove review',
      )
    ) {
      this.session.run(
        (id, version) => this.session.api.removeReview(id, version, review.id),
        'Review removed.',
      );
    }
  }
}
