/** X (Twitter) card, the same picture as opengraph-image.tsx, of an update: its cover picture cropped to 1200x630. No banner: its title and first words; a draft: the default card. */
import { coverImage, coverMetadata, loadUpdateCover } from "@/lib/og/cover";

// Drawn per request so its own Cache-Control reaches the browser and
// Cloudflare; the API read behind it is reused for an hour.
export const dynamic = "force-dynamic";

export function generateImageMetadata({
	params,
}: {
	params?: { slug?: string };
}) {
	return coverMetadata(loadUpdateCover(params?.slug));
}

export default async function Image({
	params,
}: {
	params: Promise<{ slug: string }>;
}) {
	const { slug } = await params;
	return coverImage(loadUpdateCover(slug));
}
