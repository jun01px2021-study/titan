/** X (Twitter) card, the same picture as opengraph-image.tsx, of one feed of a forum category: name, threads and replies. Unknown: the default card, public/og/titan.png. */
import { loadCategoryCard } from "@/lib/og/category-model";
import { drawDetail } from "@/lib/og/detail-card";
import { cardImage, cardMetadata } from "@/lib/og/render";
import { CARD_CACHE } from "@/lib/og/theme";

// Drawn per request so its own Cache-Control (CARD_CACHE) reaches the
// browser and Cloudflare; the API reads behind it are reused as long.
export const dynamic = "force-dynamic";

export function generateImageMetadata({
	params,
}: {
	params?: { feed?: string; id?: string };
}) {
	return cardMetadata(loadCategoryCard(params?.id, params?.feed));
}

export default async function Image({
	params,
}: {
	params: Promise<{ feed: string; id: string }>;
}) {
	const { feed, id } = await params;
	return cardImage(loadCategoryCard(id, feed), drawDetail, CARD_CACHE.thread);
}
