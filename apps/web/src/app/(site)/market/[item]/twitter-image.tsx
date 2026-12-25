/** X (Twitter) card, the same picture as opengraph-image.tsx, of one item on the Market: its picture, lowest price and how many are for sale. Missing or not public: the default card, public/og/titan.png. */
import { loadMarketItem } from "@/lib/og/catalogue-model";
import { drawDetail } from "@/lib/og/detail-card";
import { cardImage, cardMetadata } from "@/lib/og/render";
import { CARD_CACHE } from "@/lib/og/theme";

// Drawn per request so its own Cache-Control (CARD_CACHE) reaches the
// browser and Cloudflare; the API reads behind it are reused.
export const dynamic = "force-dynamic";

export function generateImageMetadata({
	params,
}: {
	params?: { item?: string };
}) {
	return cardMetadata(loadMarketItem(params?.item));
}

export default async function Image({
	params,
}: {
	params: Promise<{ item: string }>;
}) {
	const { item } = await params;
	return cardImage(loadMarketItem(item), drawDetail, CARD_CACHE.catalogue);
}
