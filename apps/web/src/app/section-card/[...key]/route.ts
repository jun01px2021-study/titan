import { cardImage } from "@/lib/og/render";
import { drawSection, loadSection } from "@/lib/og/section-card";
import { CARD_CACHE } from "@/lib/og/theme";

/**
 * Share card (Open Graph and X) of a site section (#435): /section-card/shop,
 * /section-card/arcade/giveaways. The sections are listed in
 * lib/og/sections.ts; an unknown key gets the default card,
 * public/og/titan.png. pageMetadata (lib/seo.ts) links it.
 */
export const dynamic = "force-dynamic";

export async function GET(
	_request: Request,
	{ params }: { params: Promise<{ key: string[] }> }
) {
	const { key } = await params;
	return cardImage(
		loadSection(key),
		drawSection,
		CARD_CACHE.section,
		(card) => card.stage === true
	);
}
