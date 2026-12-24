import { ProductDetails } from './catalog.models';
export function testProduct(): ProductDetails {
  return {
    id: '20db45ea-fc71-4eb0-9550-b49b39dc4dfd',
    name: 'Test shirt',
    description: '',
    sku: 'TEST-SHIRT',
    basePrice: 100,
    discountPrice: null,
    isActive: true,
    isFeatured: false,
    averageRating: 0,
    version: 'AAAAAAAAAAE=',
    brandId: null,
    brandName: null,
    categoryId: null,
    categoryName: null,
    createdAt: '2026-11-16T12:00:00Z',
    updatedAt: null,
    deletedAt: null,
    reviewCount: 0,
    images: [],
    variants: [],
  };
}
