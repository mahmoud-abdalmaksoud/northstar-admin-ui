import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import type { ProductDetails } from '../src/app/features/catalog/data-access/catalog.models';

// Opt-in only: E2E_ALLOW_WRITES=1. Point the UI proxy and API at a disposable database.
test.describe('Live SQL-backed catalog workflow', () => {
  test('renders a healthy API connection (self-test)', async ({ page }) => {
    await page.goto('/connection');
    await expect(page.getByRole('heading', { name: 'Connection status' })).toBeVisible();
    await expect(page.getByText('Healthy', { exact: true })).toHaveCount(2);
  });
  test('completes product, lookup, variant, inventory, media, review and lifecycle operations', async ({
    page,
    request,
  }) => {
    test.setTimeout(180000);
    const api = process.env['E2E_API_URL'] ?? 'http://localhost:5213/api/catalog';
    const suffix = Date.now().toString(36).toUpperCase();
    const sku = `E2E-${suffix}`;
    const variantSku = `${sku}-L`;
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const writes: { url: string; tag: string | undefined }[] = [];
    page.on('request', (req) => {
      if (
        /\/api\/catalog\/admin\/products\//.test(req.url()) &&
        ['PUT', 'POST', 'DELETE'].includes(req.method())
      )
        writes.push({ url: req.url(), tag: req.headers()['if-match'] });
    });
    await page.goto('/brands');
    await page.getByLabel('Brand name *', { exact: true }).fill(`E2E Brand ${suffix}`);
    await page.getByRole('button', { name: 'Create brand', exact: true }).click();
    await expect(page.getByRole('status').filter({ hasText: /\.$/ })).toContainText('created.');
    await page.goto('/categories');
    await page.getByLabel('Category name *', { exact: true }).fill(`E2E Category ${suffix}`);
    await page.getByRole('button', { name: 'Create category', exact: true }).click();
    await expect(page.getByRole('status').filter({ hasText: /\.$/ })).toContainText('created.');
    await page.goto('/products/new');
    await page.getByLabel('Product name *', { exact: true }).fill(`E2E Shirt ${suffix}`);
    await page
      .getByLabel('Description', { exact: true })
      .fill('Disposable browser workflow record.');
    await page.getByLabel('Product SKU *', { exact: true }).fill(sku);
    await page.getByLabel('Base price *', { exact: true }).fill('99.50');
    await page.getByLabel('Discount price', { exact: true }).fill('89.50');
    await page.getByLabel('Brand', { exact: true }).selectOption({ label: `E2E Brand ${suffix}` });
    await page
      .getByLabel('Category', { exact: true })
      .selectOption({ label: `E2E Category ${suffix}` });
    await page.getByLabel('Feature this product').check();
    await page.getByRole('button', { name: 'Create product', exact: true }).click();
    await expect(page).toHaveURL(/\/products\/[a-f0-9-]{36}$/);
    const id = page.url().split('/').pop()!;
    await expect(
      page.getByRole('heading', { name: `E2E Shirt ${suffix}`, exact: true }),
    ).toBeVisible();
    await page.getByLabel('Product name *', { exact: true }).fill(`E2E Edited ${suffix}`);
    await page.getByRole('button', { name: 'Save changes', exact: true }).click();
    await expect(page.getByRole('status').filter({ hasText: /\.$/ })).toContainText(
      'Product details saved.',
    );

    await page.getByRole('button', { name: 'Add variant', exact: true }).click();
    await page.getByLabel('Size *', { exact: true }).fill('Large');
    await page.getByLabel('Color *', { exact: true }).fill('Navy');
    await page.getByLabel('Variant SKU *', { exact: true }).fill(variantSku);
    await page.getByLabel('Initial stock *', { exact: true }).fill('10');
    await page.getByRole('button', { name: 'Create variant', exact: true }).click();
    await expect(page.getByRole('status').filter({ hasText: /\.$/ })).toContainText(
      'Variant added.',
    );
    await page.getByRole('button', { name: `Edit ${variantSku}`, exact: true }).click();
    await page.getByLabel('Price override', { exact: true }).fill('95.25');
    await page.getByRole('button', { name: 'Save variant', exact: true }).click();
    await expect(page.getByRole('status').filter({ hasText: /\.$/ })).toContainText(
      'Variant updated.',
    );
    await page.getByRole('button', { name: `Adjust stock ${variantSku}`, exact: true }).click();
    await page.getByLabel('Quantity *', { exact: true }).fill('5');
    await page.getByRole('button', { name: 'Update stock', exact: true }).click();
    await expect(page.getByText('15 in stock', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: `Adjust stock ${variantSku}`, exact: true }).click();
    await page.getByLabel('Operation', { exact: true }).selectOption('reduce');
    await page.getByLabel('Quantity *', { exact: true }).fill('20');
    await expect(page.getByText('This operation allows a maximum quantity of 15.')).toBeVisible();
    await page.getByLabel('Quantity *', { exact: true }).fill('3');
    await page.getByRole('button', { name: 'Update stock', exact: true }).click();
    await expect(page.getByText('12 in stock', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: `Deactivate ${variantSku}`, exact: true }).click();
    await expect(page.getByRole('status').filter({ hasText: /\.$/ })).toContainText(
      'Variant deactivated.',
    );
    await page.getByRole('button', { name: `Activate ${variantSku}`, exact: true }).click();
    await expect(page.getByRole('status').filter({ hasText: /\.$/ })).toContainText(
      'Variant activated.',
    );

    const imageUrl = `${new URL(page.url()).origin}/favicon.ico`;
    await page.getByRole('button', { name: 'Add image', exact: true }).click();
    await page.getByLabel('Image URL *', { exact: true }).fill(imageUrl);
    await page.getByRole('button', { name: 'Create image', exact: true }).click();
    await expect(page.getByRole('status').filter({ hasText: /\.$/ })).toContainText('Image added.');
    await page.getByRole('button', { name: 'Edit image 0', exact: true }).click();
    await page.getByLabel('Sort order *', { exact: true }).fill('1');
    await page.getByRole('button', { name: 'Save image', exact: true }).click();
    await expect(page.getByRole('status').filter({ hasText: /\.$/ })).toContainText(
      'Image updated.',
    );
    await page.getByRole('button', { name: 'Add image', exact: true }).click();
    await page.getByLabel('Image URL *', { exact: true }).fill(`${imageUrl}?second=1`);
    await page.getByLabel('Sort order *', { exact: true }).fill('2');
    await page.getByRole('button', { name: 'Create image', exact: true }).click();
    await expect(page.getByRole('status').filter({ hasText: /\.$/ })).toContainText('Image added.');
    await page.getByRole('button', { name: 'Make primary image 2', exact: true }).click();
    await expect(page.getByRole('status').filter({ hasText: /\.$/ })).toContainText(
      'Primary image updated.',
    );
    await page.getByRole('button', { name: `Assign images ${variantSku}`, exact: true }).click();
    await page.getByRole('checkbox', { name: /Image 1/ }).check();
    await expect(page.getByRole('status').filter({ hasText: /\.$/ })).toContainText(
      'Image assigned to variant.',
    );
    await expect(page.getByText('1 assigned images', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: `Assign images ${variantSku}`, exact: true }).click();
    await page.getByRole('checkbox', { name: /Image 1/ }).uncheck();
    await expect(page.getByRole('status').filter({ hasText: /\.$/ })).toContainText(
      'Image assignment removed.',
    );

    await page.getByRole('button', { name: 'Add review', exact: true }).click();
    await page.getByLabel('Author user ID *', { exact: true }).fill(`e2e-user-${suffix}`);
    await page
      .getByLabel('Comment', { exact: true })
      .fill('A review created by the live browser test.');
    await page.getByRole('button', { name: 'Create review', exact: true }).click();
    await expect(page.getByRole('status').filter({ hasText: /\.$/ })).toContainText(
      'Review added.',
    );
    await expect(
      page.getByText('A review created by the live browser test.', { exact: true }),
    ).toBeVisible();
    const response = await request.get(`${api}/admin/products/${id}`);
    expect(response.ok()).toBe(true);
    const product: ProductDetails = await response.json();
    expect(product.variants[0].stockQuantity).toBe(12);
    expect(product.variants[0].priceOverride).toBe(95.25);
    expect(product.reviewCount).toBe(1);
    expect(product.averageRating).toBe(5);
    expect(product.images.find((image) => image.sortOrder === 2)?.isMain).toBe(true);
    await page.goto(`/browse/${id}`);
    await expect(
      page.getByRole('heading', { name: `E2E Edited ${suffix}`, exact: true }),
    ).toBeVisible();
    await expect(page.getByText(`e2e-user-${suffix}`, { exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Save changes', exact: true })).toHaveCount(0);
    await page.goto(`/products/${id}`);
    await expect(page.getByRole('button', { name: 'Add review', exact: true })).toBeVisible();
    await page.getByRole('button', { name: /^Remove review / }).click();
    await page
      .getByRole('dialog')
      .getByRole('button', { name: 'Remove review', exact: true })
      .click();
    await expect(page.getByRole('heading', { name: 'No reviews yet', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Remove image 1', exact: true }).click();
    await page
      .getByRole('dialog')
      .getByRole('button', { name: 'Remove image', exact: true })
      .click();
    await expect(page.getByRole('status').filter({ hasText: /\.$/ })).toContainText(
      'Image removed.',
    );
    await page.getByRole('button', { name: `Remove ${variantSku}`, exact: true }).click();
    await page
      .getByRole('dialog')
      .getByRole('button', { name: 'Remove variant', exact: true })
      .click();
    await expect(page.getByRole('heading', { name: 'No variants yet' })).toBeVisible();
    await page.getByRole('button', { name: 'Deactivate product', exact: true }).click();
    await expect(page.getByRole('status').filter({ hasText: /\.$/ })).toContainText(
      'Product deactivated.',
    );
    expect((await request.get(`${api}/products/${id}`)).status()).toBe(404);
    await page.getByRole('button', { name: 'Activate product', exact: true }).click();
    await expect(page.getByRole('status').filter({ hasText: /\.$/ })).toContainText(
      'Product activated.',
    );
    await page.getByRole('button', { name: 'Delete product', exact: true }).click();
    await page
      .getByRole('dialog')
      .getByRole('button', { name: 'Delete product', exact: true })
      .click();
    await expect(page).toHaveURL(/\/deleted$/);
    await page.getByRole('link', { name: `E2E Edited ${suffix}`, exact: true }).click();
    await expect(page.getByRole('button', { name: 'Restore product', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Add image', exact: true })).toHaveCount(0);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await page.getByRole('button', { name: 'Restore product', exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/products/${id}$`));
    await expect(page.getByRole('button', { name: 'Activate product', exact: true })).toBeVisible();
    expect((await request.get(`${api}/products/${id}`)).status()).toBe(404);
    expect(writes.length).toBeGreaterThan(20);
    for (const write of writes) expect(write.tag, write.url).toMatch(/^"[A-Za-z0-9+/]{11}="$/);
    expect(errors).toEqual([]);
  });
});
