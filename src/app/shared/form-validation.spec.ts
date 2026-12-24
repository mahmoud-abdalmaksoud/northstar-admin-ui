import { FormControl, FormGroup } from '@angular/forms';
import {
  MAX_SAFE_PRICE,
  httpUrl,
  integer,
  money,
  pricePair,
  requiredText,
  sku,
} from './form-validation';
describe('Catalog input rules', () => {
  it('rejects whitespace-only required names', () => {
    expect(requiredText(new FormControl('  '))).toEqual({ required: true });
  });
  it('accepts normalized SKU input and rejects punctuation or leading hyphens', () => {
    expect(sku(new FormControl(' shirt-xl '))).toBeNull();
    expect(sku(new FormControl('-SHIRT'))).not.toBeNull();
    expect(sku(new FormControl('SKU_1'))).not.toBeNull();
    expect(sku(new FormControl('A'.repeat(51)))).not.toBeNull();
  });
  it('allows zero, null optional prices and cents; rejects negative, fractional cents and unsafe amounts', () => {
    for (const value of [null, 0, 12.34, MAX_SAFE_PRICE])
      expect(money(new FormControl(value)))
        .withContext(String(value))
        .toBeNull();
    for (const value of [-1, 1.234, Infinity, MAX_SAFE_PRICE + 1])
      expect(money(new FormControl(value))).not.toBeNull();
  });
  it('rejects discounts above base price and permits clearing a discount', () => {
    const form = new FormGroup(
      { basePrice: new FormControl(10), discountPrice: new FormControl<number | null>(11) },
      { validators: pricePair },
    );
    expect(form.hasError('discount')).toBeTrue();
    form.controls.discountPrice.setValue(null);
    expect(form.valid).toBeTrue();
  });
  it('requires whole stock quantities', () => {
    expect(integer(new FormControl(1.5))).not.toBeNull();
    expect(integer(new FormControl(2))).toBeNull();
  });
  it('only permits absolute HTTP and HTTPS image URLs', () => {
    expect(httpUrl(new FormControl('https://example.test/image.jpg'))).toBeNull();
    for (const value of ['javascript:alert(1)', 'data:image/svg+xml,a', '/photo.png', ''])
      expect(httpUrl(new FormControl(value))).not.toBeNull();
  });
});
