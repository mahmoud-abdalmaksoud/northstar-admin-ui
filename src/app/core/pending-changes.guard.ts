import { inject } from '@angular/core';
import { CanDeactivateFn } from '@angular/router';
import { ConfirmService } from '../shared/confirm.service';
export interface PendingChanges {
  hasUnsaved(): boolean;
}
export const pendingChangesGuard: CanDeactivateFn<PendingChanges> = (component) =>
  !component.hasUnsaved() ||
  inject(ConfirmService).ask(
    'Leave without saving?',
    'Your unsaved changes will be discarded.',
    'Discard edits',
  );
