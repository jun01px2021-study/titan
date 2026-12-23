import type { CSSProperties } from "react";

import { normalizeQuality, qualityColor } from "@/lib/items";

/**
 * The quality colour behind the art of a shop front tile. Spread it on the
 * element with the `shop-art` class (shop-front.css).
 */
export const shopArt = (quality: string | null | undefined) => ({
	"data-quality": (normalizeQuality(quality) ?? "Common").toLowerCase(),
	style: { "--q": qualityColor(quality) } as CSSProperties,
});
