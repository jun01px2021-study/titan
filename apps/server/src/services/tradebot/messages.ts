// Decline reasons of the trade bot as the text a player reads: one short
// line per case with what the player can do next (#1253).

/** Where a player sets up the Steam Guard Mobile Authenticator (ends trade holds). */
export const AUTHENTICATOR_HELP_URL = "https://store.steampowered.com/mobile";

/** Tradebot reason codes (sent by the bot, or a Steam state) → user-facing text. */
export const DECLINE_MESSAGES: Record<string, string> = {
	ADMIN_FAILED: "Staff closed this order.",
	CONFIRMATION_REQUIRED:
		"Steam asked the bot for a mobile confirmation, which it never gives. The offer was cancelled; send a new one.",
	DESCRIPTIONS_UNAVAILABLE:
		"Steam could not show the items in your offer for a long time. Send a new offer.",
	ESCROW:
		"Steam would put this trade on hold, so the bot did not take it. Turn on the Steam Guard Mobile Authenticator, wait until Steam lifts the hold, then send a new offer.",
	GIVES_ITEMS:
		"The offer asked for items from the bot. Only give items, do not ask for any.",
	IN_ESCROW:
		"Steam is holding this trade (trade hold of up to 15 days). Your gems or credits come only once Steam hands the items to the bot; if the trade is cancelled, nothing is taken.",
	INVALID_ITEM: "The offer contained items that are not part of your order.",
	MANUAL_ORDER:
		"You still have a metal order from before the bot. Cancel it in the exchange, start a new order there and use its code.",
	MISSING_CODE: "The trade offer message did not contain your order code.",
	NO_ITEMS: "The offer contained no items.",
	NOT_IN_BACKPACK:
		"Steam finished the trade but the items are not in the bot's backpack yet. The bot checks again in a few minutes; nothing to do.",
	NOT_TRADABLE: "One or more items in the offer are not tradable.",
	OFFER_ACCEPTED:
		"The bot accepted your offer. Your gems or credits come as soon as Steam finishes the trade and the items are in the bot's backpack.",
	OFFER_ACTIVE: "The bot is checking your offer. Keep it open on Steam.",
	ORDER_ALREADY_PAID:
		"This order was already paid. Create a new order to trade more.",
	ORDER_CANCELLED:
		"This order was cancelled. Create a new order and use its code.",
	ORDER_EXPIRED: "This order had expired. Create a new order and use its code.",
	ORDER_HELD:
		"Another offer for this order is already on hold for manual review. Do not send more offers.",
	ORDER_NOT_FOUND: "No open order matched the code in the offer.",
	ORDER_NOT_PENDING:
		"Your order was already being processed with another offer.",
	PARTNER_MISMATCH: "The order code belongs to a different Steam account.",
	REAL_TIME_TRADE: "Real-time trades are not accepted. Send a trade offer.",
	STEAM_CANCELED:
		"The offer was cancelled on Steam, so your items were not taken. Send a new offer if your order is still open.",
	STEAM_CANCELED_GUARD:
		"The offer was cancelled from a Steam Guard confirmation, so your items were not taken. Send a new offer.",
	STEAM_COUNTERED:
		"The offer was changed into a counter offer, which the bot never accepts. Send a new offer with exactly your order's items.",
	STEAM_DECLINED:
		"The offer was declined on Steam, so your items were not taken. Send a new offer if your order is still open.",
	STEAM_EXPIRED:
		"The offer expired on Steam before the trade finished, so your items were not taken. Send a new offer.",
	STEAM_FAILED:
		"The trade was cancelled or failed on Steam, so your items were not taken.",
	STEAM_INVALID:
		"Steam marked the offer as invalid, so your items were not taken. Send a new offer.",
	STEAM_INVALID_ITEMS:
		"Some items in the offer were no longer in your backpack, so Steam stopped the trade. Check your items and send a new offer.",
	STEAM_REVERSED:
		"Steam reversed this trade after it finished, so the gems or credits it gave were taken back. Contact support if this is a mistake.",
	STEAM_ROLLED_BACK:
		"Steam rolled the trade back, so the items went back to you and nothing was paid. Send a new offer.",
	TRADE_HOLD:
		"Your Steam account has a trade hold, so the bot cannot take your items now. Turn on the Steam Guard Mobile Authenticator, wait until Steam lifts the hold, then start the order.",
	WRONG_COUNT: "The offer did not contain exactly the items of your order.",
};

export const declineMessage = (reason: string): string =>
	DECLINE_MESSAGES[reason] ?? "Your trade offer was declined.";

/** The trade hold warning with the number of days (order refused, or the bot's check). */
export const tradeHoldMessage = (days: number): string =>
	`Your Steam account has a trade hold of ${days} ${days === 1 ? "day" : "days"}, so the bot cannot take your items now. Turn on the Steam Guard Mobile Authenticator (${AUTHENTICATOR_HELP_URL}); after 7 days with it, trades are instant.`;
