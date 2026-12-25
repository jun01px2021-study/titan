/** X (Twitter) card, the same picture as opengraph-image.tsx, of a giveaway: its prizes, host, entries, and when it ends or who won. Missing: the default card, public/og/titan.png. */
import { drawDetail } from "@/lib/og/detail-card";
import { loadGiveaway } from "@/lib/og/load-arcade";
import { cardImage, cardMetadata } from "@/lib/og/render";
import { CARD_CACHE } from "@/lib/og/theme";

// Drawn per request so its own Cache-Control (CARD_CACHE) reaches the
// browser and Cloudflare; the API read behind it is reused for ten minutes.
export const dynamic = "force-dynamic";

export function generateImageMetadata({
	params,
}: {
	params?: { id?: string };
}) {
	return cardMetadata(loadGiveaway(params?.id));
}

export default async function Image({
	params,
}: {
	params: Promise<{ id: string }>;
}) {
	const { id } = await params;
	return cardImage(loadGiveaway(id), drawDetail, CARD_CACHE.giveaway);
}
