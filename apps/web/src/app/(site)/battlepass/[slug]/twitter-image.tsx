/**
 * X (Twitter) card, the same picture as opengraph-image.tsx, of a battle
 * pass: its banner or rarest rewards, how many tiers and rewards it has, and
 * when it ends. Missing or switched off: the default card,
 * public/og/titan.png.
 */
import { drawDetail } from "@/lib/og/detail-card";
import { loadBattlepass } from "@/lib/og/load-battlepass";
import { cardImage, cardMetadata } from "@/lib/og/render";
import { CARD_CACHE } from "@/lib/og/theme";

// Drawn per request so its own Cache-Control (CARD_CACHE) reaches the
// browser and Cloudflare; the API read behind it is reused for six hours.
export const dynamic = "force-dynamic";

export function generateImageMetadata({
	params,
}: {
	params?: { slug?: string };
}) {
	return cardMetadata(loadBattlepass(params?.slug));
}

export default async function Image({
	params,
}: {
	params: Promise<{ slug: string }>;
}) {
	const { slug } = await params;
	return cardImage(loadBattlepass(slug), drawDetail, CARD_CACHE.battlepass);
}
