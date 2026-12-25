/** X (Twitter) card, the same picture as opengraph-image.tsx, of a trade post: what is offered and what is wanted. Missing or not public: the default card, public/og/titan.png. */
import { drawDetail } from "@/lib/og/detail-card";
import { cardImage, cardMetadata } from "@/lib/og/render";
import { CARD_CACHE } from "@/lib/og/theme";
import { loadTradePost } from "@/lib/og/trade-post-model";

// Drawn per request so its own Cache-Control (CARD_CACHE) reaches the
// browser and Cloudflare; the API reads behind it are reused.
export const dynamic = "force-dynamic";

export function generateImageMetadata({
	params,
}: {
	params?: { id?: string };
}) {
	return cardMetadata(loadTradePost(params?.id));
}

export default async function Image({
	params,
}: {
	params: Promise<{ id: string }>;
}) {
	const { id } = await params;
	return cardImage(loadTradePost(id), drawDetail, CARD_CACHE.trade);
}
