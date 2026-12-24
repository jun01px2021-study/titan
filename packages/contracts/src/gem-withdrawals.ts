import { BOT_GEMS_HOLD_DAYS } from "./withdrawal-limits";

/**
 * Whether gems can leave the site, in words (titantf/titan#524): the docs
 * show one of these, by the `withdraw` switch (./feature-switches). The Terms say the same in their own words.
 */
export const GEM_WITHDRAWAL_TEXT = {
	closed:
		"Gems have no cash value and cannot be withdrawn or exchanged for TF2 items or money.",
	open: `Gems you bought with TF2 metal or keys, or earned by playing, can be exchanged for TF2 items from our trade bot, at 1,000 gems per Refined Metal. After you buy gems with TF2 metal or keys, you can withdraw again ${BOT_GEMS_HOLD_DAYS} days later. All other gems, such as gems from other players and anything you win in a game of chance, can never be withdrawn. Gems have no cash value and are never paid out as money.`,
} as const;

/** The page that takes the orders, and its name in a link. */
export const GEM_WITHDRAWAL_PAGE = {
	href: "/bank/withdraw",
	title: "TF2 items for gems",
} as const;
