/** X (Twitter) card, the same picture as opengraph-image.tsx, of a guild's results: its banner and public season numbers. No such guild: the default card, public/og/titan.png. */
import { drawDetail } from "@/lib/og/detail-card";
import { loadGuildResults } from "@/lib/og/guild-load";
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
	return cardMetadata(loadGuildResults(params?.tag));
}

export default async function Image({
	params,
}: {
	params: Promise<{ tag: string }>;
}) {
	const { tag } = await params;
	return cardImage(loadGuildResults(tag), drawDetail, CARD_CACHE.guild);
}
