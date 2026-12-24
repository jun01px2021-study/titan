/** X (Twitter) card, the same picture as opengraph-image.tsx, of a shop bundle: its items, its price and what it saves. A missing one shares the site's default card. */
import { drawDetail } from "@/lib/og/detail-card";
import { loadBundle } from "@/lib/og/load-bundle";
import { cardImage, cardMetadata } from "@/lib/og/render";
import { CARD_CACHE } from "@/lib/og/theme";

// Drawn per request so its own Cache-Control (CARD_CACHE) reaches the
// browser and Cloudflare; the API read behind it is reused for a while.
export const dynamic = "force-dynamic";

export function generateImageMetadata({
	params,
}: {
	params?: { slug?: string };
}) {
	return cardMetadata(loadBundle(params?.slug));
}

export default async function Image({
	params,
}: {
	params: Promise<{ slug: string }>;
}) {
	const { slug } = await params;
	return cardImage(loadBundle(slug), drawDetail, CARD_CACHE.catalogue);
}
