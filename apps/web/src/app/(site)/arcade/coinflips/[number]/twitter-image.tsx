/** X (Twitter) card, the same picture as opengraph-image.tsx, of a coinflip: both players, what they put in, and the winner or the open seat. Missing or cancelled: the default card, public/og/titan.png. */
import { drawDetail } from "@/lib/og/detail-card";
import { loadCoinflip } from "@/lib/og/load-arcade";
import { cardImage, cardMetadata } from "@/lib/og/render";
import { CARD_CACHE } from "@/lib/og/theme";

// Drawn per request so its own Cache-Control (CARD_CACHE) reaches the
// browser and Cloudflare; the API read behind it is reused for two minutes.
export const dynamic = "force-dynamic";

export function generateImageMetadata({
	params,
}: {
	params?: { number?: string };
}) {
	return cardMetadata(loadCoinflip(params?.number));
}

export default async function Image({
	params,
}: {
	params: Promise<{ number: string }>;
}) {
	const { number } = await params;
	return cardImage(loadCoinflip(number), drawDetail, CARD_CACHE.coinflip);
}
