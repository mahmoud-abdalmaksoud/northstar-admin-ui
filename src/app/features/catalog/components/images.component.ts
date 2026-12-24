import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ConfirmService } from '../../../shared/confirm.service';
import { FieldErrorComponent } from '../../../shared/field-error.component';
import { httpUrl, integer } from '../../../shared/form-validation';
import { ProductDetails, ProductImage } from '../data-access/catalog.models';
import { ProductSessionService } from '../data-access/product-session.service';

@Component({
  selector: 'app-images',
  standalone: true,
  imports: [ReactiveFormsModule, FieldErrorComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './images.component.html',
})
export class ImagesComponent {
  readonly product = input.required<ProductDetails>();
  readonly session = inject(ProductSessionService);
  private readonly confirm = inject(ConfirmService);
  readonly open = signal(false);
  readonly selected = signal<ProductImage | null>(null);
  readonly broken = signal<ReadonlySet<string>>(new Set());
  readonly form = inject(NonNullableFormBuilder).group({
    imageUrl: ['', [httpUrl, Validators.maxLength(2048)]],
    sortOrder: [0, [Validators.required, integer, Validators.min(0), Validators.max(2147483647)]],
    makePrimary: false,
  });
  constructor() {
    this.session.watchDraft('image', this.form, () => this.open());
  }
  safeUrl(value: string): string | null {
    try {
      const url = new URL(value);
      return ['http:', 'https:'].includes(url.protocol) ? url.href : null;
    } catch {
      return null;
    }
  }
  brokenImage(id: string): void {
    this.broken.update((values) => new Set([...values, id]));
  }
  edit(image: ProductImage | null): void {
    this.selected.set(image);
    this.open.set(true);
    this.form.reset(
      image
        ? { imageUrl: image.imageUrl, sortOrder: image.sortOrder, makePrimary: false }
        : { imageUrl: '', sortOrder: 0, makePrimary: false },
    );
  }
  save(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const selected = this.selected();
    const value = this.form.getRawValue();
    value.imageUrl = value.imageUrl.trim();
    this.session.run(
      (id, version) =>
        selected
          ? this.session.api.updateImage(id, version, selected.id, {
              imageUrl: value.imageUrl,
              sortOrder: value.sortOrder,
            })
          : this.session.api.addImage(id, version, value),
      selected ? 'Image updated.' : 'Image added.',
      undefined,
      'image',
    );
  }
  primary(image: ProductImage): void {
    this.session.run(
      (id, version) => this.session.api.primaryImage(id, version, image.id),
      'Primary image updated.',
    );
  }
  async remove(image: ProductImage): Promise<void> {
    if (
      await this.confirm.ask(
        'Remove image?',
        'This also removes every variant assignment for this image. This cannot be undone.',
        'Remove image',
      )
    ) {
      this.session.run(
        (id, version) => this.session.api.removeImage(id, version, image.id),
        'Image removed.',
      );
    }
  }
}
