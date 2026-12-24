import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

@Component({
  selector: 'app-pagination',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (totalPages() > 1 || totalCount() > 0) {
      <nav class="pagination" aria-label="Pagination">
        <p class="muted">
          Showing page <strong>{{ page() }}</strong> of <strong>{{ totalPages() }}</strong> ({{
            totalCount()
          }}
          total)
        </p>
        <div class="actions">
          <button
            type="button"
            class="button secondary small"
            [disabled]="page() <= 1 || disabled()"
            (click)="go(page() - 1)"
          >
            Previous
          </button>
          <button
            type="button"
            class="button secondary small"
            [disabled]="page() >= totalPages() || disabled()"
            (click)="go(page() + 1)"
          >
            Next
          </button>
        </div>
      </nav>
    }
  `,
})
export class PaginationComponent {
  readonly page = input.required<number>();
  readonly pageSize = input.required<number>();
  readonly totalCount = input.required<number>();
  readonly disabled = input(false);
  readonly pageChange = output<number>();

  readonly totalPages = computed(() =>
    Math.max(1, Math.ceil(this.totalCount() / Math.max(1, this.pageSize()))),
  );

  go(next: number): void {
    const clamped = Math.max(1, Math.min(this.totalPages(), next));
    if (clamped !== this.page()) {
      this.pageChange.emit(clamped);
    }
  }
}
