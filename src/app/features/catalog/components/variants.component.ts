import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, effect, inject, input, signal } from '@angular/core';
import {
  FormControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { ConfirmService } from '../../../shared/confirm.service';
import { FieldErrorComponent } from '../../../shared/field-error.component';
import { integer, money, requiredText, sku } from '../../../shared/form-validation';
import { ProductDetails, Variant } from '../data-access/catalog.models';
import { ProductSessionService } from '../data-access/product-session.service';

@Component({
  selector: 'app-variants',
  standalone: true,
  imports: [ReactiveFormsModule, DecimalPipe, FieldErrorComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './variants.component.html',
})
export class VariantsComponent {
  readonly product = input.required<ProductDetails>();
  readonly session = inject(ProductSessionService);
  private readonly confirm = inject(ConfirmService);
  private readonly fb = inject(NonNullableFormBuilder);
  readonly mode = signal<'closed' | 'variant' | 'stock' | 'images'>('closed');
  readonly selected = signal<Variant | null>(null);
  private readonly assignmentState = signal<Record<string, boolean>>({});
  readonly form = this.fb.group({
    size: ['', [requiredText, Validators.maxLength(50)]],
    color: ['', [requiredText, Validators.maxLength(100)]],
    variantSKU: ['', sku],
    stockQuantity: [
      0,
      [Validators.required, integer, Validators.min(0), Validators.max(2147483647)],
    ],
    priceOverride: new FormControl<number | null>(null, money),
  });
  readonly stockForm = this.fb.group({
    operation: this.fb.control<'restock' | 'reduce'>('restock'),
    quantity: [1, [Validators.required, integer, Validators.min(1), Validators.max(2147483647)]],
  });
  edit(variant: Variant | null): void {
    this.selected.set(variant);
    this.mode.set('variant');
    this.form.reset(
      variant
        ? { ...variant }
        : { size: '', color: '', variantSKU: '', stockQuantity: 0, priceOverride: null },
    );
  }
  openStock(variant: Variant): void {
    this.selected.set(variant);
    this.stockForm.reset({ operation: 'restock', quantity: 1 });
    this.mode.set('stock');
  }
  constructor() {
    effect(
      () => {
        if (this.session.failure()) this.assignmentState.set({});
      },
      { allowSignalWrites: true },
    );
    this.session.watchDraft('variant', this.form, () => this.mode() === 'variant');
    this.session.watchDraft('stock', this.stockForm, () => this.mode() === 'stock');
  }
  openImages(variant: Variant): void {
    this.assignmentState.set({});
    this.selected.set(variant);
    this.mode.set('images');
  }
  assigned(imageId: string): boolean {
    return this.assignmentState()[imageId] ?? this.selected()?.imageIds.includes(imageId) ?? false;
  }
  save(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const value = this.form.getRawValue();
    const selected = this.selected();
    const input = {
      ...value,
      size: value.size.trim(),
      color: value.color.trim(),
      variantSKU: value.variantSKU.trim().toUpperCase(),
    };
    this.session.run(
      (id, version) =>
        selected
          ? this.session.api.updateVariant(id, version, selected.id, {
              size: input.size,
              color: input.color,
              variantSKU: input.variantSKU,
              priceOverride: input.priceOverride,
            })
          : this.session.api.addVariant(id, version, input),
      selected ? 'Variant updated.' : 'Variant added.',
      undefined,
      'variant',
    );
  }
  stockLimit(): number {
    const stock = this.selected()?.stockQuantity ?? 0;
    return this.stockForm.controls.operation.value === 'reduce' ? stock : 2147483647 - stock;
  }
  adjustStock(): void {
    this.stockForm.markAllAsTouched();
    const value = this.stockForm.getRawValue();
    const selected = this.selected();
    if (this.stockForm.invalid || !selected || value.quantity > this.stockLimit()) return;
    this.session.run(
      (id, version) =>
        this.session.api.stock(id, version, selected.id, value.operation, value.quantity),
      'Stock updated.',
      undefined,
      'stock',
    );
  }
  status(variant: Variant): void {
    this.session.run(
      (id, version) => this.session.api.variantStatus(id, version, variant.id, !variant.isActive),
      variant.isActive ? 'Variant deactivated.' : 'Variant activated.',
    );
  }
  async remove(variant: Variant): Promise<void> {
    if (
      await this.confirm.ask(
        'Remove variant?',
        `Remove ${variant.variantSKU} and its image assignments? This cannot be undone.`,
        'Remove variant',
      )
    ) {
      this.session.run(
        (id, version) => this.session.api.removeVariant(id, version, variant.id),
        'Variant removed.',
      );
    }
  }
  assign(imageId: string, event: Event): void {
    const selected = this.selected();
    if (!selected || !(event.target instanceof HTMLInputElement)) return;
    const checked = event.target.checked;
    this.assignmentState.update((value) => ({ ...value, [imageId]: checked }));
    this.session.run(
      (id, version) => this.session.api.variantImage(id, version, selected.id, imageId, checked),
      checked ? 'Image assigned to variant.' : 'Image assignment removed.',
    );
  }
}
