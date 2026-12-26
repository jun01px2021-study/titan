/** X (Twitter) card, the same picture as opengraph-image.tsx, of a blog post: its banner cropped to 1200x630. No banner: its title and first words; a draft: the default card. */
import { coverImage, coverMetadata, loadBlogCover } from "@/lib/og/cover";

// Drawn per request so its own Cache-Control reaches the browser and
// Cloudflare; the API read behind it is reused for an hour.
export const dynamic = "force-dynamic";

export function generateImageMetadata({
	params,
}: {
	params?: { id?: string };
}) {
	return coverMetadata(loadBlogCover(params?.id));
}

export default async function Image({
	params,
}: {
	params: Promise<{ id: string }>;
}) {
	const { id } = await params;
	return coverImage(loadBlogCover(id));
}
