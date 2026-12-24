/** Share card of an art contest: the winning picture cropped to 1200x630 (lib/og/cover.ts). No winner yet: the default card, public/og/titan.png. */
import { coverImage, coverMetadata, loadContestCover } from "@/lib/og/cover";

// Drawn per request so its own Cache-Control reaches the browser and
// Cloudflare; the API read behind it is reused for an hour.
export const dynamic = "force-dynamic";

export function generateImageMetadata({
	params,
}: {
	params?: { id?: string };
}) {
	return coverMetadata(loadContestCover(params?.id));
}

export default async function Image({
	params,
}: {
	params: Promise<{ id: string }>;
}) {
	const { id } = await params;
	return coverImage(loadContestCover(id));
}
