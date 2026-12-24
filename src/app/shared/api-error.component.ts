import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { ApiFailure } from '../core/http/api-error';

@Component({
  selector: 'app-api-error',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<div class="error-panel" role="alert">
    <strong>{{ error().message }}</strong>
    @if (error().issues.length) {
      <ul>
        @for (issue of error().issues; track $index) {
          <li>{{ issue.field ? issue.field + ': ' : '' }}{{ issue.message }}</li>
        }
      </ul>
    }
    @if (error().traceId) {
      <details>
        <summary>Request reference</summary>
        <code>{{ error().traceId }}</code>
      </details>
    }
    @if (retryLabel()) {
      <button type="button" class="button secondary" (click)="retry.emit()">
        {{ retryLabel() }}
      </button>
    }
  </div>`,
})
export class ApiErrorComponent {
  readonly error = input.required<ApiFailure>();
  readonly retryLabel = input('Try again');
  readonly retry = output<void>();
}
