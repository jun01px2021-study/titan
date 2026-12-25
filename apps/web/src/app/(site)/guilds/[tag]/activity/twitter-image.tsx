/** X (Twitter) card, the same picture as opengraph-image.tsx, of a guild's log: its banner and latest public lines. No such guild: the default card, public/og/titan.png. */
import { drawDetail } from "@/lib/og/detail-card";
import { loadGuildLog } from "@/lib/og/guild-load";
import { cardImage, cardMetadata } from "@/lib/og/render";
import { CARD_CACHE } from "@/lib/og/theme";

// Drawn per request so its own Cache-Control (CARD_CACHE) reaches the
// browser and Cloudflare; the API reads behind it are reused for an hour.
export const dynamic = "force-dynamic";

export function generateImageMetadata({
	params,
}: {
	params?: { tag?: string };
}) {
	return cardMetadata(loadGuildLog(params?.tag));
}

export default async function Image({
	params,
}: {
	params: Promise<{ tag: string }>;
}) {
	const { tag } = await params;
	return cardImage(loadGuildLog(tag), drawDetail, CARD_CACHE.guild);
}
