// The addresses of the Wardrobe's pictures (apps/web/public/wardrobe, drawn by
// apps/web/scripts/wardrobe-art). Browsers and the edge keep a picture for
// hours, so its address says which drawing it is.

/** Raise it when the pictures are drawn again under the same names. */
const DRAWING = 2;

/** "pose-1.webp" as the website serves it now. */
export const wardrobeArt = (file: string): string =>
	`/wardrobe/${file}?v=${DRAWING}`;
