import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  ViewChild,
  inject,
} from '@angular/core';
import { ConfirmService } from './confirm.service';

@Component({
  selector: 'app-confirmation',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<dialog
    #dialog
    aria-labelledby="confirm-title"
    aria-describedby="confirm-message"
    (cancel)="cancel($event)"
  >
    <h2 id="confirm-title">{{ confirm.request()?.title }}</h2>
    <p id="confirm-message">{{ confirm.request()?.message }}</p>
    <div class="actions">
      <button type="button" class="button secondary" (click)="confirm.close(false)">Cancel</button>
      <button type="button" class="button danger" (click)="confirm.close(true)">
        {{ confirm.request()?.action }}
      </button>
    </div>
  </dialog>`,
})
export class ConfirmationComponent implements AfterViewInit, OnDestroy {
  readonly confirm = inject(ConfirmService);
  @ViewChild('dialog', { static: true }) private dialog!: ElementRef<HTMLDialogElement>;
  private readonly previousFocus = document.activeElement;
  ngAfterViewInit(): void {
    this.dialog.nativeElement.showModal();
  }
  cancel(event: Event): void {
    event.preventDefault();
    this.confirm.close(false);
  }
  ngOnDestroy(): void {
    this.dialog.nativeElement.close();
    if (this.previousFocus instanceof HTMLElement && this.previousFocus.isConnected)
      this.previousFocus.focus();
  }
}
