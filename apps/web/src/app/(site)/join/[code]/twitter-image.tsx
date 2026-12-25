/** X (Twitter) card, the same picture as opengraph-image.tsx, of a player's invite link: their picture, name and what both sides get. A wrong code: the default card, public/og/titan.png. */
import { drawDetail } from "@/lib/og/detail-card";
import { loadPlayerInvite } from "@/lib/og/player-invite-load";
import { cardImage, cardMetadata } from "@/lib/og/render";
import { CARD_CACHE } from "@/lib/og/theme";

// Drawn per request so its own Cache-Control reaches the browser and
// Cloudflare; the API read behind it is reused for an hour.
export const dynamic = "force-dynamic";

export function generateImageMetadata({
	params,
}: {
	params?: { code?: string };
}) {
	return cardMetadata(loadPlayerInvite(params?.code));
}

export default async function Image({
	params,
}: {
	params: Promise<{ code: string }>;
}) {
	const { code } = await params;
	return cardImage(loadPlayerInvite(code), drawDetail, CARD_CACHE.profile);
}
