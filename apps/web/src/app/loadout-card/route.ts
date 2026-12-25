import { drawDetail } from "@/lib/og/detail-card";
import { loadLink } from "@/lib/og/load-loadout";
import { cardImage } from "@/lib/og/render";
import { CARD_CACHE } from "@/lib/og/theme";

/**
 * Share card (Open Graph and X) of a TF2 loadout whose items are in its link
 * (#2031): /loadout-card?c=soldier&primary=18. The same query as
 * /loadout/shared, which links it. A query without a class gets the default
 * card.
 */
export const dynamic = "force-dynamic";

export function GET(request: Request) {
	return cardImage(
		loadLink(new URL(request.url).search),
		drawDetail,
		CARD_CACHE.item
	);
}
