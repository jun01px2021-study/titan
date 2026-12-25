/** X (Twitter) card, the same picture as opengraph-image.tsx, of one workshop collection: its items' pictures, maker and size. Missing, unlisted or empty: the default card, public/og/titan.png. */
import { drawDetail } from "@/lib/og/detail-card";
import { loadCollection } from "@/lib/og/load-workshop";
import { cardImage, cardMetadata } from "@/lib/og/render";
import { CARD_CACHE } from "@/lib/og/theme";

// Drawn per request so its own Cache-Control (CARD_CACHE) reaches the
// browser and Cloudflare; the API read behind it is reused for an hour.
export const dynamic = "force-dynamic";

export function generateImageMetadata({
	params,
}: {
	params?: { id?: string };
}) {
	return cardMetadata(loadCollection(params?.id));
}

export default async function Image({
	params,
}: {
	params: Promise<{ id: string }>;
}) {
	const { id } = await params;
	return cardImage(loadCollection(id), drawDetail, CARD_CACHE.workshop);
}
