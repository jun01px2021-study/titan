/** X (Twitter) card, the same picture as opengraph-image.tsx, of a community vote: question, result so far and banner. Removed: the default card, public/og/titan.png. */
import { drawDetail } from "@/lib/og/detail-card";
import { cardImage, cardMetadata } from "@/lib/og/render";
import { CARD_CACHE } from "@/lib/og/theme";
import { loadVote } from "@/lib/og/vote-model";

// Drawn per request so its own Cache-Control (CARD_CACHE) reaches the
// browser and Cloudflare; the API reads behind it are reused as long.
export const dynamic = "force-dynamic";

export function generateImageMetadata({
	params,
}: {
	params?: { id?: string };
}) {
	return cardMetadata(loadVote(params?.id));
}

export default async function Image({
	params,
}: {
	params: Promise<{ id: string }>;
}) {
	const { id } = await params;
	return cardImage(loadVote(id), drawDetail, CARD_CACHE.vote);
}
