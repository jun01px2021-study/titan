/** X (Twitter) card, the same picture as opengraph-image.tsx, of a reply to a post: author, text, picture and likes. Removed or not for everybody: the default card, public/og/titan.png. */
import { drawDetail } from "@/lib/og/detail-card";
import { loadPostReply } from "@/lib/og/post-model";
import { cardImage, cardMetadata } from "@/lib/og/render";
import { CARD_CACHE } from "@/lib/og/theme";

// Drawn per request so its own Cache-Control (CARD_CACHE) reaches the
// browser and Cloudflare; the API reads behind it are reused as long.
export const dynamic = "force-dynamic";

export function generateImageMetadata({
	params,
}: {
	params?: { id?: string };
}) {
	return cardMetadata(loadPostReply(params?.id));
}

export default async function Image({
	params,
}: {
	params: Promise<{ id: string }>;
}) {
	const { id } = await params;
	return cardImage(loadPostReply(id), drawDetail, CARD_CACHE.post);
}
