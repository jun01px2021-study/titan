/** X (Twitter) card, the same picture as opengraph-image.tsx, of a weapon in a balance list: its picture and what it does now. A missing one shares the site's default card. */
import { drawDetail } from "@/lib/og/detail-card";
import { loadBalanceWeapon } from "@/lib/og/load-balance";
import { cardImage, cardMetadata } from "@/lib/og/render";
import { CARD_CACHE } from "@/lib/og/theme";

// Drawn per request so its own Cache-Control (CARD_CACHE) reaches the
// browser and Cloudflare; the API read behind it is reused for a while.
export const dynamic = "force-dynamic";

export function generateImageMetadata({
	params,
}: {
	params?: { id?: string; list?: string };
}) {
	return cardMetadata(loadBalanceWeapon(params?.list, params?.id));
}

export default async function Image({
	params,
}: {
	params: Promise<{ id: string; list: string }>;
}) {
	const { id, list } = await params;
	return cardImage(loadBalanceWeapon(list, id), drawDetail, CARD_CACHE.vote);
}
