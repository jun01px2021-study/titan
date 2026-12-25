/** X (Twitter) card, the same picture as opengraph-image.tsx, of a player's farm. Missing: the default card, public/og/titan.png. */
import { drawDetail } from "@/lib/og/detail-card";
import { loadFarm } from "@/lib/og/load-arcade";
import { cardImage, cardMetadata } from "@/lib/og/render";
import { CARD_CACHE } from "@/lib/og/theme";

// Drawn per request so its own Cache-Control (CARD_CACHE) reaches the
// browser and Cloudflare; the API read behind it is reused for half an hour.
export const dynamic = "force-dynamic";

export function generateImageMetadata({
	params,
}: {
	params?: { steamId?: string };
}) {
	return cardMetadata(loadFarm(params?.steamId));
}

export default async function Image({
	params,
}: {
	params: Promise<{ steamId: string }>;
}) {
	const { steamId } = await params;
	return cardImage(loadFarm(steamId), drawDetail, CARD_CACHE.farm);
}
