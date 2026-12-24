import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

export const requiredText: ValidatorFn = (control) =>
  typeof control.value === 'string' && control.value.trim().length > 0 ? null : { required: true };
export const integer: ValidatorFn = (control) =>
  control.value === null || Number.isInteger(control.value) ? null : { integer: true };
export const MAX_SAFE_PRICE = 9999999999.99;
export const money: ValidatorFn = (control) => {
  const value: unknown = control.value;
  if (value === null || value === '') return null;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > MAX_SAFE_PRICE)
    return { money: true };
  return Math.abs(value * 100 - Math.round(value * 100)) < 0.001 ? null : { cents: true };
};
export const sku: ValidatorFn = (control) =>
  typeof control.value === 'string' && /^[A-Z0-9][A-Z0-9-]{0,49}$/i.test(control.value.trim())
    ? null
    : { sku: true };
export const httpUrl: ValidatorFn = (control) => {
  try {
    const url = new URL(String(control.value));
    return ['http:', 'https:'].includes(url.protocol) ? null : { url: true };
  } catch {
    return { url: true };
  }
};
export const pricePair: ValidatorFn = (group) => {
  const base: unknown = group.get('basePrice')?.value;
  const discount: unknown = group.get('discountPrice')?.value;
  return typeof discount === 'number' && typeof base === 'number' && discount > base
    ? { discount: true }
    : null;
};
export function validationMessage(control: AbstractControl): string {
  const errors: ValidationErrors | null = control.errors;
  if (!errors) return '';
  if (errors['server']) return String(errors['server']);
  if (errors['required']) return 'This field is required.';
  if (errors['maxlength'])
    return `Use ${String(errors['maxlength'].requiredLength)} characters or fewer.`;
  if (errors['sku'])
    return 'Use up to 50 letters, numbers or hyphens, starting with a letter or number.';
  if (errors['money']) return 'Enter a nonnegative price within the supported range.';
  if (errors['cents']) return 'Use at most two decimal places.';
  if (errors['integer']) return 'Enter a whole number.';
  if (errors['url']) return 'Enter a complete HTTP or HTTPS URL.';
  if (errors['min']) return `Enter at least ${String(errors['min'].min)}.`;
  if (errors['max']) return `Enter no more than ${String(errors['max'].max)}.`;
  return 'Check this value.';
}
