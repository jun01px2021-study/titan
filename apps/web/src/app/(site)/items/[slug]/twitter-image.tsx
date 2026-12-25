/** X (Twitter) card, the same picture as opengraph-image.tsx, of one item of the catalog: its picture, price now and how many are for sale. Missing or not public: the default card, public/og/titan.png. */
import { loadCatalogItem } from "@/lib/og/catalogue-model";
import { drawDetail } from "@/lib/og/detail-card";
import { cardImage, cardMetadata } from "@/lib/og/render";
import { CARD_CACHE } from "@/lib/og/theme";

// Drawn per request so its own Cache-Control (CARD_CACHE) reaches the
// browser and Cloudflare; the API reads behind it are reused.
export const dynamic = "force-dynamic";

export function generateImageMetadata({
	params,
}: {
	params?: { slug?: string };
}) {
	return cardMetadata(loadCatalogItem(params?.slug));
}

export default async function Image({
	params,
}: {
	params: Promise<{ slug: string }>;
}) {
	const { slug } = await params;
	return cardImage(loadCatalogItem(slug), drawDetail, CARD_CACHE.catalogue);
}
