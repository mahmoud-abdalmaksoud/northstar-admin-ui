import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { ADMIN_PERMISSIONS } from '../src/app/core/auth/staff-auth.models';
import { testProduct } from '../src/app/features/catalog/data-access/catalog.testing';

const SUPER_ADMIN_AUTH = {
  accessToken: 'e2e-staff-access-token',
  expiresAtUtc: '2099-01-01T00:00:00Z',
  session: {
    staffId: '11111111-1111-1111-1111-111111111111',
    userId: '22222222-2222-2222-2222-222222222222',
    sessionId: '33333333-3333-3333-3333-333333333333',
    email: 'admin@northstar.test',
    displayName: 'E2E SuperAdmin',
    roles: ['SuperAdmin'],
    permissions: Object.values(ADMIN_PERMISSIONS),
    mfaVerifiedAtUtc: new Date().toISOString(),
    permissionVersion: 1,
  },
};

test.describe('Catalog browser states', () => {
  test.beforeEach(async ({ page, context }) => {
    const baseUrl = process.env['E2E_UI_URL'] ?? 'http://localhost:4201';
    await context.addCookies([{ name: 'ns_staff_xsrf', value: 'e2e-xsrf', url: baseUrl }]);
    await page.route('**/api/admin/auth/refresh', (route) =>
      route.fulfill({ json: SUPER_ADMIN_AUTH }),
    );
    await page.route('**/api/catalog/**', async (route) => {
      const url = new URL(route.request().url());
      if (url.pathname.endsWith('/brands') || url.pathname.endsWith('/categories')) {
        await route.fulfill({ json: [] });
        return;
      }
      if (url.pathname.endsWith('/reviews')) {
        await route.fulfill({
          json: {
            productId: testProduct().id,
            version: testProduct().version,
            reviews: { items: [], page: 1, pageSize: 10, totalCount: 0 },
          },
        });
        return;
      }
      if (url.pathname.endsWith(testProduct().id)) {
        await route.fulfill({ json: testProduct() });
        return;
      }
      const query = url.searchParams;
      await route.fulfill({
        json: {
          items: query.get('search') === 'missing' ? [] : [testProduct()],
          page: Number(query.get('page') ?? 1),
          pageSize: Number(query.get('pageSize') ?? 20),
          totalCount: query.get('search') === 'missing' ? 0 : 25,
        },
      });
    });
    await page.goto('/products');
    await expect(page.getByRole('link', { name: 'Test shirt', exact: true })).toBeVisible();
  });
  test('shows the catalog and semantic navigation (self-test)', async ({ page }) => {
    await expect(page.getByRole('heading', { name: 'Products', exact: true })).toBeVisible();
    await expect(page.getByRole('main')).toHaveCSS('padding-left', '40px');
    await expect(page.getByRole('button', { name: 'Menu', exact: true })).toBeHidden();
    await expect(page.getByRole('link', { name: 'Test shirt', exact: true })).toBeVisible();
    await expect(
      page
        .getByRole('navigation', { name: 'Main navigation' })
        .getByRole('link', { name: 'Products', exact: true }),
    ).toHaveAttribute('aria-current', 'page');
  });
  test('applies filters, paginates, and restores query state using browser history', async ({
    page,
  }) => {
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await expect(page).toHaveURL(/page=2/);
    await expect(page.getByText('Page 2 of 2')).toBeVisible();
    await page.getByRole('button', { name: 'Filters', exact: true }).click();
    await page.getByLabel('Featured', { exact: true }).selectOption('false');
    await page.getByLabel('Sort by').selectOption('name');
    await page.getByRole('button', { name: 'Apply filters' }).click();
    await expect(page).toHaveURL(/isFeatured=false/);
    await expect(page).toHaveURL(/sort=name/);
    await page.getByLabel('Search products').fill('missing');
    await page.getByRole('button', { name: 'Search', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'No products found' })).toBeVisible();
    await page.goBack();
    await expect(page.getByRole('link', { name: 'Test shirt', exact: true })).toBeVisible();
    await expect(page.getByLabel('Search products')).toHaveValue('');
  });
  test('displays API errors and recovers after an explicit retry', async ({ page }) => {
    await page.route('**/api/catalog/admin/products?**', (route) =>
      route.fulfill({
        status: 503,
        json: {
          errors: [{ code: 'test.unavailable', message: 'Test service unavailable', field: null }],
          traceId: 'test-reference',
        },
      }),
    );
    await page.getByRole('button', { name: 'Refresh catalog' }).click();
    await expect(page.getByRole('alert')).toContainText('Test service unavailable');
    await page.unroute('**/api/catalog/admin/products?**');
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByRole('link', { name: 'Test shirt', exact: true })).toBeVisible();
  });
  test('shows access-denied and network errors without a blank page', async ({ page }) => {
    await page.route('**/api/catalog/admin/products?**', (route) =>
      route.fulfill({ status: 403, json: {} }),
    );
    await page.getByRole('button', { name: 'Refresh catalog' }).click();
    await expect(page.getByRole('alert')).toContainText('do not have permission');
    await page.unroute('**/api/catalog/admin/products?**');
    await page.route('**/api/catalog/admin/products?**', (route) => route.abort('failed'));
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByRole('alert')).toContainText('Cannot reach the NorthStar API');
  });
  test('validates product forms and confirms navigation with unsaved input', async ({ page }) => {
    await page.getByRole('link', { name: 'Add product', exact: true }).first().click();
    await expect(page.getByRole('heading', { name: 'Add product' })).toBeVisible();
    await page.getByLabel('Product name *', { exact: true }).fill('   ');
    await page.getByLabel('Product SKU *', { exact: true }).fill('bad_sku');
    await page.getByLabel('Base price *', { exact: true }).fill('10');
    await page.getByLabel('Discount price', { exact: true }).fill('11');
    await page.getByRole('button', { name: 'Create product', exact: true }).click();
    await expect(page.getByText('This field is required.', { exact: true })).toBeVisible();
    await expect(page.getByText('Discount price cannot exceed the base price.')).toBeVisible();
    await page.getByRole('link', { name: 'Back to products' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(page.getByLabel('Product SKU *', { exact: true })).toHaveValue('bad_sku');
    await page.getByRole('link', { name: 'Back to products' }).click();
    await page.getByRole('button', { name: 'Discard edits', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Products', exact: true })).toBeVisible();
  });
  test('retains edits after a stale-version response and does not replay the write', async ({
    page,
  }) => {
    let writes = 0;
    await page.route(`**/api/catalog/admin/products/${testProduct().id}`, async (route) => {
      if (route.request().method() === 'PUT') {
        writes++;
        await route.fulfill({
          status: 412,
          json: {
            errors: [
              {
                code: 'catalog.concurrency',
                message: 'Another editor changed the record.',
                field: null,
              },
            ],
          },
        });
      } else await route.fallback();
    });
    await page.getByRole('link', { name: 'Test shirt', exact: true }).click();
    await page.getByLabel('Product name *', { exact: true }).fill('Unsaved edit');
    await page.getByRole('button', { name: 'Save changes', exact: true }).click();
    await expect(page.getByRole('alert')).toContainText('changed since you opened');
    await expect(page.getByLabel('Product name *', { exact: true })).toHaveValue('Unsaved edit');
    await expect(page.getByRole('button', { name: 'Save changes', exact: true })).toBeDisabled();
    expect(writes).toBe(1);
    await page.getByRole('button', { name: 'Reload latest product' }).click();
    await expect(page.getByLabel('Product name *', { exact: true })).toHaveValue('Test shirt');
  });
  test('guards unsaved variant drafts when leaving the product', async ({ page }) => {
    await page.getByRole('link', { name: 'Test shirt', exact: true }).click();
    await page.getByRole('button', { name: 'Add variant', exact: true }).click();
    await page.getByLabel('Size *', { exact: true }).fill('Unsaved size');
    await page
      .getByRole('navigation', { name: 'Main navigation' })
      .getByRole('link', { name: 'Brands', exact: true })
      .click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.getByRole('dialog').getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(page.getByLabel('Size *', { exact: true })).toHaveValue('Unsaved size');
    await page
      .getByRole('form', { name: 'Variant details' })
      .getByRole('button', { name: 'Cancel', exact: true })
      .click();
    await page
      .getByRole('navigation', { name: 'Main navigation' })
      .getByRole('link', { name: 'Brands', exact: true })
      .click();
    await expect(page.getByRole('heading', { name: 'Brands', exact: true })).toBeVisible();
  });
  test('navigates product section anchors without leaving the product route', async ({ page }) => {
    await page.getByRole('link', { name: 'Test shirt', exact: true }).click();
    await page
      .getByRole('navigation', { name: 'Product sections' })
      .getByRole('link', { name: 'Images', exact: true })
      .click();
    await expect(page).toHaveURL(new RegExp(`/products/${testProduct().id}#images$`));
    await expect(
      page.getByRole('heading', { name: 'Product images', exact: true }),
    ).toBeInViewport();
    await page
      .getByRole('navigation', { name: 'Product sections' })
      .getByRole('link', { name: 'Reviews', exact: true })
      .click();
    await expect(page).toHaveURL(new RegExp(`/products/${testProduct().id}#reviews$`));
    await expect(page.getByRole('heading', { name: 'Reviews', exact: true })).toBeInViewport();
  });
  test('passes axe scans for list, form, detail and confirmation dialog', async ({ page }) => {
    await expect(page.getByRole('link', { name: 'Test shirt', exact: true })).toBeVisible();
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await page.getByRole('link', { name: 'Test shirt', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Product details', exact: true })).toBeVisible();
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await page.getByRole('button', { name: 'Delete product', exact: true }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  });
  test('adapts to mobile and tablet and supports keyboard navigation', async ({ page }) => {
    for (const width of [390, 768, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      await expect(page.getByRole('link', { name: 'Test shirt', exact: true })).toBeVisible();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      ).toBe(true);
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('button', { name: 'Menu', exact: true }).click();
    await page
      .getByRole('navigation', { name: 'Main navigation' })
      .getByRole('link', { name: 'Brands', exact: true })
      .click();
    await expect(page.getByRole('heading', { name: 'Brands', exact: true })).toBeVisible();
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await page.goto('/products');
    await expect(page.getByRole('link', { name: 'Test shirt', exact: true })).toBeVisible();
    await page.getByRole('main').focus();
    const skip = page.getByRole('link', { name: 'Skip to content' });
    for (let step = 0; step < 8; step++) {
      if (await skip.evaluate((element) => element === document.activeElement)) break;
      await page.keyboard.press('Shift+Tab');
    }
    await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('main')).toBeFocused();
    await expect(page).toHaveURL(/\/products#main$/);
  });
});
