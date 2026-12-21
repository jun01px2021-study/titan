import { drawDocs, loadDocs } from "@/lib/og/docs-card";
import { cardImage } from "@/lib/og/render";
import { CARD_CACHE } from "@/lib/og/theme";

/**
 * Share card (Open Graph and X) of the docs page at /docs/<slug>: its
 * section, title and description. Unknown page: the default card,
 * public/og/titan.png. A route of its own because Next.js refuses an
 * opengraph-image file under the docs [...slug] catch-all ("Catch-all must
 * be the last part of the URL"). docsMetadata links it.
 */
export const dynamic = "force-dynamic";

export async function GET(
	_request: Request,
	{ params }: { params: Promise<{ slug: string[] }> }
) {
	const { slug } = await params;
	return cardImage(loadDocs(slug), drawDocs, CARD_CACHE.docs);
}
