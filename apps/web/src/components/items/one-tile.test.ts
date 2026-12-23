import { expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

/*
 * One item tile, one preview card (#1621). A page that frames an item itself,
 * or opens a card from fields it picked by hand, shows the same copy without
 * its effect, level or gift. Draw an item with `ItemTile` (item-tile.tsx), or
 * with `ItemPicture` (item-picture.tsx) where the place is the frame, and
 * pass the item as the API sent it.
 */
const ROOT = join(import.meta.dir, "../../../../..");
const HOME = "/components/items/";
const CODE = /\.tsx?$/;
const NOT_CODE = /\.(test|d)\.tsx?$/;
const COMMENT = /\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm;
const OWN_TILE =
	/<Item(?:Thumb|Img|Hover)\b|\bitemFrame\(|\bitem-frame\b(?!\.css)|\bsrc=\{brandCardStill\(/;

/** Places that still draw their own. Only ever take one out of this list. */
const STILL_OWN = [
	"apps/web/src/components/commerce/item-card.tsx",
	"apps/web/src/components/commerce/site-shop-shelf.tsx",
	"apps/web/src/components/flair/backpack-cosmetics.tsx",
	"apps/web/src/components/flair/look-tiles.tsx",
	"apps/web/src/components/inventory/inspect-picture.tsx",
	"apps/web/src/components/market/browse/market-card.tsx",
	"apps/web/src/components/market/browse/shelf.tsx",
	"apps/web/src/components/social/profile-trades-market.tsx",
	"apps/web/src/components/workshop/designer/item-card.tsx",
];

test("no new place draws an item with its own tile or card", () => {
	const own = ["apps/desktop/src", "apps/web/src", "packages/site/src"]
		.flatMap((dir) =>
			readdirSync(join(ROOT, dir), { recursive: true }).map(
				(file) => `${dir}/${String(file).replaceAll("\\", "/")}`
			)
		)
		.filter(
			(file) => CODE.test(file) && !(NOT_CODE.test(file) || file.includes(HOME))
		)
		.filter((file) =>
			OWN_TILE.test(readFileSync(join(ROOT, file), "utf8").replace(COMMENT, ""))
		)
		.sort();
	expect(own).toEqual(STILL_OWN);
});
