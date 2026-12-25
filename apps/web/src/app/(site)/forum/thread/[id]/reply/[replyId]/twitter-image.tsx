/** X (Twitter) card, the same picture as opengraph-image.tsx, of a forum reply: author, text and the thread's title. Removed or folded after reports: the default card, public/og/titan.png. */
import { drawDetail } from "@/lib/og/detail-card";
import { loadForumReplyCard } from "@/lib/og/forum-reply-model";
import { cardImage, cardMetadata } from "@/lib/og/render";
import { CARD_CACHE } from "@/lib/og/theme";

// Drawn per request so its own Cache-Control (CARD_CACHE) reaches the
// browser and Cloudflare; the API reads behind it are reused as long.
export const dynamic = "force-dynamic";

export function generateImageMetadata({
	params,
}: {
	params?: { id?: string; replyId?: string };
}) {
	return cardMetadata(loadForumReplyCard(params?.id, params?.replyId));
}

export default async function Image({
	params,
}: {
	params: Promise<{ id: string; replyId: string }>;
}) {
	const { id, replyId } = await params;
	return cardImage(
		loadForumReplyCard(id, replyId),
		drawDetail,
		CARD_CACHE.thread
	);
}
