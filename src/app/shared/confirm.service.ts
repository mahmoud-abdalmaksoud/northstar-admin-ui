import { Injectable, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class ConfirmService {
  readonly request = signal<{ title: string; message: string; action: string } | null>(null);
  private resolve?: (confirmed: boolean) => void;
  ask(title: string, message: string, action: string): Promise<boolean> {
    this.resolve?.(false);
    this.request.set({ title, message, action });
    return new Promise<boolean>((resolve) => {
      this.resolve = resolve;
    });
  }
  close(confirmed: boolean): void {
    this.request.set(null);
    this.resolve?.(confirmed);
    this.resolve = undefined;
  }
}
