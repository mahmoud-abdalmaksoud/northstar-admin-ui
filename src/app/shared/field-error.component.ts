import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { AbstractControl } from '@angular/forms';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { map, startWith, switchMap } from 'rxjs';
import { validationMessage } from './form-validation';

@Component({
  selector: 'app-field-error',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `@if (state(); as value) {
    @if (value.visible) {
      <span class="field-error" role="alert">{{ value.message }}</span>
    }
  }`,
})
export class FieldErrorComponent {
  readonly control = input.required<AbstractControl>();
  readonly state = toSignal(
    toObservable(this.control).pipe(
      switchMap((control) =>
        control.events.pipe(
          startWith(null),
          map(() => ({
            visible: control.touched && control.invalid,
            message: validationMessage(control),
          })),
        ),
      ),
    ),
  );
}
