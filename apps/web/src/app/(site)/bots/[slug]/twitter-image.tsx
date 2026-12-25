/** X (Twitter) card, the same picture as opengraph-image.tsx, of a news bot: its picture, name, what it does and its numbers. No such bot: the default card, public/og/titan.png. */
import { drawDetail } from "@/lib/og/detail-card";
import { loadBot } from "@/lib/og/load-bot";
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
	return cardMetadata(loadBot(params?.slug));
}

export default async function Image({
	params,
}: {
	params: Promise<{ slug: string }>;
}) {
	const { slug } = await params;
	return cardImage(loadBot(slug), drawDetail, CARD_CACHE.post);
}
