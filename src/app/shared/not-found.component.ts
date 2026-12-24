import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
@Component({
  standalone: true,
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<div class="empty-state">
    <span class="empty-symbol" aria-hidden="true">⌁</span>
    <h1>Page not found</h1>
    <p>This address does not belong to the catalog workspace.</p>
    <a class="button primary" routerLink="/products">Back to products</a>
  </div>`,
})
export class NotFoundComponent {}
