/** X (Twitter) card, the same picture as opengraph-image.tsx, of one workshop contract: its reward, first task, poster and slots left. Missing, not approved, cancelled or taken down: the default card, public/og/titan.png. */
import { drawDetail } from "@/lib/og/detail-card";
import { loadContract } from "@/lib/og/load-workshop";
import { cardImage, cardMetadata } from "@/lib/og/render";
import { CARD_CACHE } from "@/lib/og/theme";

// Drawn per request so its own Cache-Control (CARD_CACHE) reaches the
// browser and Cloudflare; the API read behind it is reused for an hour.
export const dynamic = "force-dynamic";

export function generateImageMetadata({
	params,
}: {
	params?: { id?: string };
}) {
	return cardMetadata(loadContract(params?.id));
}

export default async function Image({
	params,
}: {
	params: Promise<{ id: string }>;
}) {
	const { id } = await params;
	return cardImage(loadContract(id), drawDetail, CARD_CACHE.workshop);
}
