// Addresses of the shop's pages without zod: the shop's front links to them.

/** The Seasonal section (./shop-seasonal.ts). */
export const SHOP_SEASONAL_PATH = "/shop/seasonal";

/** Where a bundle's page is on the site. */
export const bundlePath = (slug: string): string => `/shop/bundles/${slug}`;
