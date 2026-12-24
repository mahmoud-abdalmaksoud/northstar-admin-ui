import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ProductFormComponent } from './product-form.component';
import { testProduct } from '../data-access/catalog.testing';
import { ApiFailure } from '../../../core/http/api-error';

describe('Product form behavior', () => {
  let fixture: ComponentFixture<ProductFormComponent>;
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ProductFormComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    fixture = TestBed.createComponent(ProductFormComponent);
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    http.expectOne('/api/catalog/brands').flush([]);
    http.expectOne('/api/catalog/categories').flush([]);
    fixture.detectChanges();
  });
  afterEach(() => http.verify());
  it('blocks invalid submission and displays field-level feedback', () => {
    const save = jasmine.createSpy('save');
    fixture.componentInstance.save.subscribe(save);
    fixture.componentInstance.submit();
    fixture.detectChanges();
    TestBed.flushEffects();
    fixture.detectChanges();
    expect(save).not.toHaveBeenCalled();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('This field is required.');
  });
  it('emits full replacement input with normalized SKU and explicit nullable relationships', () => {
    const save = jasmine.createSpy('save');
    fixture.componentInstance.save.subscribe(save);
    fixture.componentInstance.form.setValue({
      name: ' Shirt ',
      description: '',
      sku: ' shirt-a ',
      basePrice: 12.34,
      discountPrice: null,
      brandId: '',
      categoryId: '',
      isFeatured: false,
    });
    fixture.componentInstance.submit();
    expect(save).toHaveBeenCalledWith({
      name: 'Shirt',
      description: null,
      sku: 'SHIRT-A',
      basePrice: 12.34,
      discountPrice: null,
      brandId: null,
      categoryId: null,
      isFeatured: false,
    });
  });
  it('retains an existing inactive assignment absent from active lookups', () => {
    fixture.componentRef.setInput('product', {
      ...testProduct(),
      brandId: 'old-brand',
      brandName: 'Retained brand',
    });
    fixture.detectChanges();
    expect(fixture.componentInstance.form.controls.brandId.value).toBe('old-brand');
    const select = (fixture.nativeElement as HTMLElement).querySelector<HTMLSelectElement>(
      '#product-brand',
    );
    expect(select?.value).toBe('old-brand');
    expect(select?.textContent).toContain('Retained brand');
  });
  it('keeps edits and marks server validation against the correct control', () => {
    fixture.componentInstance.form.controls.name.setValue('Unsaved name');
    fixture.componentRef.setInput(
      'failure',
      new ApiFailure(409, 'Conflict', [
        { code: 'sku_taken', field: 'sku', message: 'Already in use' },
      ]),
    );
    fixture.detectChanges();
    expect(fixture.componentInstance.form.controls.name.value).toBe('Unsaved name');
    expect(fixture.componentInstance.form.controls.sku.hasError('server')).toBeTrue();
  });
  it('disables editing and submission while saving', () => {
    fixture.componentRef.setInput('busy', true);
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('fieldset')?.disabled).toBeTrue();
  });
});
