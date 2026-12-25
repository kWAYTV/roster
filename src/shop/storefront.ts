export interface Product {
  available: number | null;
  /** Value for the buy call. */
  kind: string;
  name: string;
  price_cents: number;
}

export interface Storefront {
  balance_cents: number;
  has_key: boolean;
  products: Product[];
}

export const MAX_PER_ORDER = 10;

export function euros(cents: number): string {
  return `€${(cents / 100).toFixed(2)}`;
}
