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
	/<Item(?:Thumb|Img|Hover)\b|\bitemFrame\(|\bitem-frame\b(?!\.css)/;

/** Places that still draw their own. Only ever take one out of this list. */
const STILL_OWN = [
	"apps/web/src/components/admin/items/item-bits.tsx",
	"apps/web/src/components/admin/items/items-grid.tsx",
	"apps/web/src/components/admin/items/items-table.tsx",
	"apps/web/src/components/admin/items/submission-picker.tsx",
	"apps/web/src/components/battlepass/campaign-showcase.tsx",
	"apps/web/src/components/battlepass/pass-reward.tsx",
	"apps/web/src/components/birthday/gifts/gift-contents.tsx",
	"apps/web/src/components/blueprints/blueprint-card.tsx",
	"apps/web/src/components/blueprints/craft-confirm-dialog.tsx",
	"apps/web/src/components/blueprints/craft-history.tsx",
	"apps/web/src/components/blueprints/explainer-art.tsx",
	"apps/web/src/components/blueprints/output-drawing.tsx",
	"apps/web/src/components/blueprints/pool-chances.tsx",
	"apps/web/src/components/blueprints/sheet-parts.tsx",
	"apps/web/src/components/bounty-heads/trophy-shelf-card.tsx",
	"apps/web/src/components/casino/item-tile.tsx",
	"apps/web/src/components/challenges/community-reward-tiles.tsx",
	"apps/web/src/components/challenges/factory/reward-items.tsx",
	"apps/web/src/components/challenges/reward-tile.tsx",
	"apps/web/src/components/chemistry/bench.tsx",
	"apps/web/src/components/coinflip/bits.tsx",
	"apps/web/src/components/commerce/daily-deals/deals-admin.tsx",
	"apps/web/src/components/commerce/daily-deals/deals-plan.tsx",
	"apps/web/src/components/commerce/front/drop-shelf.tsx",
	"apps/web/src/components/commerce/front/front-tile.tsx",
	"apps/web/src/components/commerce/front/hero-tile.tsx",
	"apps/web/src/components/commerce/front/popular-shelf.tsx",
	"apps/web/src/components/commerce/item-card.tsx",
	"apps/web/src/components/commerce/item-visuals.tsx",
	"apps/web/src/components/commerce/site-shop-shelf.tsx",
	"apps/web/src/components/daily-games/reward-rows.tsx",
	"apps/web/src/components/flair/backpack-cosmetics.tsx",
	"apps/web/src/components/flair/look-tiles.tsx",
	"apps/web/src/components/guilds-hq/hq/log-line.tsx",
	"apps/web/src/components/home-widgets/widgets/drops.tsx",
	"apps/web/src/components/home-widgets/widgets/supply.tsx",
	"apps/web/src/components/home-widgets/widgets/tracked.tsx",
	"apps/web/src/components/inventory/chest-contents.tsx",
	"apps/web/src/components/inventory/chest-reel/chest-reel.tsx",
	"apps/web/src/components/inventory/equip-dialog.tsx",
	"apps/web/src/components/inventory/equip-target.tsx",
	"apps/web/src/components/inventory/inspect-picture.tsx",
	"apps/web/src/components/inventory/loadout-slot-tile.tsx",
	"apps/web/src/components/inventory/weapon-loadout.tsx",
	"apps/web/src/components/item-catalog/catalog-tile.tsx",
	"apps/web/src/components/item-catalog/item-detail.tsx",
	"apps/web/src/components/market/auctions/auction-hero.tsx",
	"apps/web/src/components/market/auctions/auction-howto.tsx",
	"apps/web/src/components/market/auctions/bid-tower-figure.tsx",
	"apps/web/src/components/market/browse/market-card.tsx",
	"apps/web/src/components/market/browse/market-ticker.tsx",
	"apps/web/src/components/market/browse/shelf.tsx",
	"apps/web/src/components/market/item-market/item-hero.tsx",
	"apps/web/src/components/market/item-tile.tsx",
	"apps/web/src/components/name-tags/name-card.tsx",
	"apps/web/src/components/name-tags/name-tag-shelf.tsx",
	"apps/web/src/components/notify/item-found-dialog.tsx",
	"apps/web/src/components/paint/paint-target-row.tsx",
	"apps/web/src/components/secret-santa/gift-item.tsx",
	"apps/web/src/components/secret-santa/opening-parts.tsx",
	"apps/web/src/components/servers/play/live-reward.tsx",
	"apps/web/src/components/social/featured-items-picker.tsx",
	"apps/web/src/components/social/profile-trades-market.tsx",
	"apps/web/src/components/supply/admin/offer-items.tsx",
	"apps/web/src/components/supply/admin/rotation/item-thumb.tsx",
	"apps/web/src/components/supply/admin/rotation/pick-list.tsx",
	"apps/web/src/components/supply/admin/rotation/plan-search.tsx",
	"apps/web/src/components/supply/admin/rotation/pool-add-dialog.tsx",
	"apps/web/src/components/supply/admin/rotation/pool-row.tsx",
	"apps/web/src/components/supply/buy-dialog-view.tsx",
	"apps/web/src/components/supply/delivery-track.tsx",
	"apps/web/src/components/supply/offer-card.tsx",
	"apps/web/src/components/tf2/item-tile.tsx",
	"apps/web/src/components/tf2/outpost/trade-tile.tsx",
	"apps/web/src/components/unbox/item-reveal-card.tsx",
	"apps/web/src/components/workshop/designer/item-card.tsx",
	"apps/web/src/components/xmas/advent/rewards.tsx",
	"packages/site/src/components/social/post-items.tsx",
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
