/** X (Twitter) card, the same picture as opengraph-image.tsx, of an art contest: the winning picture cropped to 1200x630. No winner yet: its title and brief. */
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
