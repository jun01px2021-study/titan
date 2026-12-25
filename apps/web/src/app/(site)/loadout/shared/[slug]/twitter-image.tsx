/** X (Twitter) card of a saved TF2 loadout: its items, its name and who made it. A private or missing one shares the site's default card. */
import { drawDetail } from "@/lib/og/detail-card";
import { loadLoadout } from "@/lib/og/load-loadout";
import { cardImage, cardMetadata } from "@/lib/og/render";
import { CARD_CACHE } from "@/lib/og/theme";

// Drawn per request so its own Cache-Control (CARD_CACHE) reaches the
// browser and Cloudflare; the API read behind it is reused for a while.
export const dynamic = "force-dynamic";

export function generateImageMetadata({
	params,
}: {
	params?: { slug?: string };
}) {
	return cardMetadata(loadLoadout(params?.slug));
}

export default async function Image({
	params,
}: {
	params: Promise<{ slug: string }>;
}) {
	const { slug } = await params;
	return cardImage(loadLoadout(slug), drawDetail, CARD_CACHE.loadout);
}
