// The poses that look the same as another one (#1968): priced, but no shop
// sells them any more. Copies players own keep working.
import { LOOKALIKE_IDS } from "@hype/contracts/pose-lookalikes";
import { siteItemFunction } from "@hype/contracts/site-items";

/** The functions of these poses, for a filter or a test. */
export const LOOKALIKE_FUNCTION = new RegExp(
	`^(?:${LOOKALIKE_IDS.map((id) => siteItemFunction({ id, source: "wardrobe" })).join("|")})$`,
	"u"
);
