/** What the trade bot takes and gives, without zod, for client bundles (`./bot-exchange` re-exports it). */

/** The two items the bot takes as payment. */
export const BOT_ITEMS = ["keys", "refined"] as const;
export type BotItem = (typeof BOT_ITEMS)[number];

export const BOT_PRODUCTS = ["gems", "credits", "plus"] as const;
export type BotProduct = (typeof BOT_PRODUCTS)[number];

/** The exact Steam name of each item, as the trade window shows it. */
export const BOT_ITEM_NAMES: Record<BotItem, string> = {
	keys: "Mann Co. Supply Crate Key",
	refined: "Refined Metal",
};
