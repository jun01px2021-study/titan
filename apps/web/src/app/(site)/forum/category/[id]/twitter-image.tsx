/** X (Twitter) card, the same picture as opengraph-image.tsx, of a forum category: name, what it is for, threads and replies. Unknown: the default card, public/og/titan.png. */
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
	params?: { id?: string };
}) {
	return cardMetadata(loadCategoryCard(params?.id));
}

export default async function Image({
	params,
}: {
	params: Promise<{ id: string }>;
}) {
	const { id } = await params;
	return cardImage(loadCategoryCard(id), drawDetail, CARD_CACHE.thread);
}
