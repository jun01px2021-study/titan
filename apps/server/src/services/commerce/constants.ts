// Business constants of the commerce package (values from the legacy PHP).

import { ENV } from "../../env.server";

/** Sell Gems: 1 gem = $0.30 credits (sell.php / gems.php). Credits are cents. */
export const SELL_GEM_CREDIT_CENTS = 30;
/** Withdraw Gems: 1,000 gems → 1 Refined Metal (includes a 100 gem fee). */
export const WITHDRAW_GEMS_PER_REFINED = 1000;
/** Buy Gems via Steam trade: 1 Refined Metal → 900 gems (buy.php). */
export const BUY_GEMS_PER_REFINED = 900;
/** Refined metal is stored in scrap units on withdraw orders (9 scrap = 1 ref). */
export const SCRAP_PER_REFINED = 9;
/** Client-side cap from legacy forms. */
export const MAX_EXCHANGE_AMOUNT = 1_000_000;
/**
 * The site's Steam trade link for manual payments (Refined Metal for gems or
 * credits, TF2 keys for Titan+ and startup invoices): the SITE_TRADE_URL
 * setting. Null when unset: then no manual Steam-trade payment is offered.
 */
export const SITE_TRADE_URL: string | null = ENV.SITE_TRADE_URL?.trim() || null;
/** Steam group required for the free trial (plus.php). */
export const STEAM_GROUP_GID = "10769852";
/** Group id 10769852 as a 64-bit group id (103582791429521408 + gid). */
export const STEAM_GROUP_URL =
	"https://steamcommunity.com/gid/103582791440291260";

/** Legacy promotion ids (promotion_claim.promotionid). */
export const PROMOTION_STAY_HOME = 1;
export const PROMOTION_FREE_TRIAL = 2;

/** Upper bound of units in one cart (abuse guard; legacy had none). */
export { MAX_CART_ITEMS as MAX_CART_UNITS } from "@hype/contracts/commerce";

/** Shop categories, "Any" first: the list the site and the game share. */
export { SHOP_CATEGORIES } from "@hype/contracts/shop-categories";

/** Item types that can be previewed in-game with `/preview <id>`. */
export const PREVIEWABLE_TYPES = new Set([
	"Name Dye",
	"Chat Dye",
	"Battle Call",
	"Medic Cry",
	"Ubercharge Reaction",
	"Death Cry",
	"REM",
	"Dispenser Theme",
	"Charge Reaction",
]);

/** Rarity order high → low (sort 7); reversed for sort 8. */
export const QUALITY_ORDER_DESC = [
	"Titanium",
	"Iconic",
	"Lost",
	"Corrupted",
	"Exotic",
	"Sacred",
	"Grand",
	"Divine",
	"Holy",
	"Mythic",
	"Legendary",
	"Epic",
	"Rare",
	"Uncommon",
	"Common",
] as const;
