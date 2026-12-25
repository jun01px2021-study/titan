/** X (Twitter) card, the same picture as opengraph-image.tsx, of what a player owns of the collection: their best items and the value. Missing or not public: the default card, public/og/titan.png. */
import { drawDetail } from "@/lib/og/detail-card";
import { loadChecklist } from "@/lib/og/inventory-model";
import { cardImage, cardMetadata } from "@/lib/og/render";
import { CARD_CACHE } from "@/lib/og/theme";

// Drawn per request so its own Cache-Control (CARD_CACHE) reaches the
// browser and Cloudflare; the API reads behind it are reused.
export const dynamic = "force-dynamic";

export function generateImageMetadata({
	params,
}: {
	params?: { user?: string };
}) {
	return cardMetadata(loadChecklist(params?.user));
}

export default async function Image({
	params,
}: {
	params: Promise<{ user: string }>;
}) {
	const { user } = await params;
	return cardImage(loadChecklist(user), drawDetail, CARD_CACHE.inventory);
}
