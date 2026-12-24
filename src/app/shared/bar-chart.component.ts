import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

export interface BarDatum {
  label: string;
  value: number;
  displayValue: string;
  secondaryValue?: number;
}

@Component({
  selector: 'app-bar-chart',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (items().length === 0) {
      <p class="muted">{{ emptyMessage() }}</p>
    } @else {
      <div class="chart-bars" role="img" [attr.aria-label]="ariaLabel()">
        @for (row of bars(); track row.label) {
          <div class="chart-row">
            <span class="chart-label" [title]="row.label">{{ row.label }}</span>
            <svg
              class="chart-svg"
              viewBox="0 0 100 12"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <rect class="chart-svg-bg" x="0" y="0" width="100" height="12" rx="6" />
              <rect
                [class]="secondaryTone() ? 'chart-svg-fill secondary-bar' : 'chart-svg-fill'"
                x="0"
                y="0"
                [attr.width]="row.pct"
                height="12"
                rx="6"
              />
            </svg>
            <span class="numeric">{{ row.displayValue }}</span>
          </div>
        }
      </div>
    }
  `,
})
export class BarChartComponent {
  readonly items = input.required<readonly BarDatum[]>();
  readonly ariaLabel = input('Data comparison chart');
  readonly emptyMessage = input('No data available for the selected range.');
  readonly secondaryTone = input(false);

  readonly bars = computed(() => {
    const list = this.items();
    const max = Math.max(1, ...list.map((d) => Math.max(0, d.value)));
    return list.map((d) => ({
      ...d,
      pct: d.value <= 0 ? 0 : Math.max(2, Math.round((d.value / max) * 100)),
    }));
  });
}
