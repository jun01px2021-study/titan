// The type and the slugs of the custom taunts (#1696), apart from ./taunts:
// every page with an item card needs these, and none of the authors, links and
// files of the full list. ./taunt-type.test.ts keeps the two the same.

/** The stored item type of a custom taunt. */
export const TAUNT_ITEM_TYPE = "Taunt";

/** The slugs of ./taunts, in its order. */
export const TAUNT_SLUGS = [
	"floss",
	"moonwalk",
	"guitar",
	"drums",
	"jacks",
	"burpees",
	"charleston",
	"bodyroll",
	"armpump",
	"disco",
	"twostep",
	"dab",
	"ninjarun",
	"fistpump",
] as const;

/** The functions the game knows: one slug per taunt. */
export const TAUNT_FUNCTION_FORMAT = new RegExp(
	`^(?:${TAUNT_SLUGS.join("|")})$`
);
