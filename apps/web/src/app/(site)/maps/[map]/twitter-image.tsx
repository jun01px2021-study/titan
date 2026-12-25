/** X (Twitter) card, the same picture as opengraph-image.tsx, of one map: its picture, mode, rating, hours played and a record. Missing: the default card, public/og/titan.png. */
import { drawDetail } from "@/lib/og/detail-card";
import { loadMapCard } from "@/lib/og/load-workshop";
import { cardImage, cardMetadata } from "@/lib/og/render";
import { CARD_CACHE } from "@/lib/og/theme";

// Drawn per request so its own Cache-Control (CARD_CACHE) reaches the
// browser and Cloudflare; the API read behind it is reused for 6 hours.
export const dynamic = "force-dynamic";

export function generateImageMetadata({
	params,
}: {
	params?: { map?: string };
}) {
	return cardMetadata(loadMapCard(params?.map));
}

export default async function Image({
	params,
}: {
	params: Promise<{ map: string }>;
}) {
	const { map } = await params;
	return cardImage(loadMapCard(map), drawDetail, CARD_CACHE.map);
}
