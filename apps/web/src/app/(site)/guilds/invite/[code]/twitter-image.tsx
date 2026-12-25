/** X (Twitter) card, the same picture as opengraph-image.tsx, of an invite to a guild: its banner, name, members and open seats. An ended invite: the default card, public/og/titan.png. */
import { drawDetail } from "@/lib/og/detail-card";
import { INVITE_CACHE, loadGuildInvite } from "@/lib/og/guild-load";
import { cardImage, cardMetadata } from "@/lib/og/render";

// Drawn per request so its own Cache-Control (INVITE_CACHE) reaches the
// browser and Cloudflare; the API reads behind it are reused for five minutes.
export const dynamic = "force-dynamic";

export function generateImageMetadata({
	params,
}: {
	params?: { code?: string };
}) {
	return cardMetadata(loadGuildInvite(params?.code));
}

export default async function Image({
	params,
}: {
	params: Promise<{ code: string }>;
}) {
	const { code } = await params;
	return cardImage(loadGuildInvite(code), drawDetail, INVITE_CACHE);
}
