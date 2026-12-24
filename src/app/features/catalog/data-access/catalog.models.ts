export type CatalogScope = 'admin' | 'browse' | 'deleted';
export type LookupKind = 'brands' | 'categories';
export interface Page<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalCount: number;
}
export interface Brand {
  id: string;
  name: string;
}
export interface Category extends Brand {
  parentCategoryId: string | null;
}
export interface ProductSummary {
  id: string;
  name: string;
  sku: string;
  basePrice: number;
  discountPrice: number | null;
  isActive: boolean;
  isFeatured: boolean;
  averageRating: number;
  version: string;
  brandId: string | null;
  brandName: string | null;
  categoryId: string | null;
  categoryName: string | null;
  createdAt: string;
  deletedAt: string | null;
  mainImageUrl?: string | null;
  isInStock?: boolean;
}
export interface ProductSuggestion {
  id: string;
  name: string;
  sku: string;
  basePrice: number;
  discountPrice: number | null;
  brandName: string | null;
  categoryName: string | null;
  mainImageUrl: string | null;
}
export interface ProductImage {
  id: string;
  imageUrl: string;
  sortOrder: number;
  isMain: boolean;
}
export interface Variant {
  id: string;
  size: string;
  color: string;
  variantSKU: string;
  stockQuantity: number;
  priceOverride: number | null;
  isActive: boolean;
  imageIds: string[];
}
export interface ProductDetails extends ProductSummary {
  description: string;
  reviewCount: number;
  updatedAt: string | null;
  images: ProductImage[];
  variants: Variant[];
}
export interface Review {
  id: string;
  rating: number;
  comment: string;
  createdAt: string;
  userId: string | null;
}
export interface ProductReviews {
  productId: string;
  version: string;
  reviews: Page<Review>;
}
export interface Mutation {
  productId: string;
  version: string;
  resourceId: string | null;
}
export interface ProductInput {
  name: string;
  description: string | null;
  sku: string;
  basePrice: number;
  discountPrice: number | null;
  isFeatured: boolean;
  brandId: string | null;
  categoryId: string | null;
}
export interface VariantInput {
  size: string;
  color: string;
  variantSKU: string;
  priceOverride: number | null;
}
export interface AddVariantInput extends VariantInput {
  stockQuantity: number;
}
export interface ImageInput {
  imageUrl: string;
  sortOrder: number;
}
export interface AddImageInput extends ImageInput {
  makePrimary: boolean;
}
export interface ReviewInput {
  userId: string;
  rating: number;
  comment: string | null;
}
export type ProductSort =
  | 'CreatedAt'
  | 'Name'
  | 'SKU'
  | 'BasePrice'
  | 'AverageRating'
  | 'createdAt'
  | 'name'
  | 'sku'
  | 'basePrice'
  | 'averageRating';
export interface ProductQuery {
  page: number;
  pageSize: number;
  search?: string;
  brandId?: string;
  categoryId?: string;
  isFeatured?: boolean;
  isActive?: boolean;
  minPrice?: number;
  maxPrice?: number;
  inStockOnly?: boolean;
  color?: string;
  sort?: ProductSort;
  descending?: boolean;
}
