// Feature flag registry without zod, for client bundles (`@hype/contracts/flags`
// re-exports it next to its schemas).
//
// Every flag the code knows is listed here with a description and its
// default. The server stores only overrides (collection `feature_flags`);
// a key that is not in this list is refused.

export interface FeatureFlagDefinition {
	/** Value used while no admin has set the flag. */
	default: boolean;
	/** One line for the admin page: what switching it off hides. */
	description: string;
	/**
	 * The game plugin that is this feature and nothing else, without `.smx`
	 * (titantf/titan#329): while the flag is off, every game server unloads it
	 * from its next map change on.
	 */
	plugin?: string;
}

export const FEATURE_FLAGS = {
	challengeNow: {
		default: true,
		description:
			"Challenge now on mission and contract pages: an empty server changes to what the player wants to play, is kept for them, and the site connects them. Off hides the buttons and changes no server any more; a server that is ready already is still kept until its time is up.",
	},
	crossServerChat: {
		default: true,
		description:
			"Cross-server chat: every public chat line in game goes to all Titan servers and the website's Global channel, shown there after a grey (place - server) tag. Team chat and commands stay local, and bans, gags and mutes stop a player's lines on every server. Off keeps public lines on their own server; !gc still sends one line everywhere.",
	},
	botOrders: {
		default: true,
		description:
			"The trade bot takes new orders: keys and metal for gems, credits or Titan+. Off pauses new orders only: the site refuses them and tells players not to send items. Orders made before the pause are still accepted, checked, paid out, refunded and cancelled as usual. Withdrawals have their own switch, botWithdrawals.",
	},
	botWithdrawals: {
		default: true,
		description:
			"The trade bot sends the metal withdrawals staff approved for it, once the server is set up for that. Off stops the bot at once: nothing is approved, handed out or sent. Offers already sent are followed to their end, and staff still deliver by hand.",
	},
	wearLoadouts: {
		default: true,
		description:
			"TF2 loadouts in game: a player wears the loadout they built on /loadout/builder on every Titan server, for free, looks only. Off takes them all away: the servers give nothing and everyone wears their own Steam items. One server alone is switched off with its own setting.",
		plugin: "titan-tf2loadout",
	},
	mine: {
		default: false,
		description:
			"Australium Mine on /arcade/mine: hit the rock for ore, buy helpers with it and smelt it for credits inside the weekly cap of the arcade games. Off hides the page and refuses digging, buying and smelting; every player's ore and helpers stay as they are.",
	},
	fishing: {
		default: false,
		description:
			"The Old Pond on /arcade/fishing: cast a line, strike when the float dips, reel things in and sell them for credits inside the weekly cap of the arcade games. Off hides the page and refuses casting, reeling and selling; every player's basket and catch book stay as they are.",
	},
	auctions: {
		default: false,
		description:
			"Auction house on /market/auctions: players put their own items up for auction and bid credits, which are held until they are outbid. Off hides the pages and refuses new auctions and bids; auctions that already run still end on time and pay out.",
	},
	houseAuctions: {
		default: false,
		description:
			"Titan's own auctions on /market/auctions: staff put up an item with a start, an end and a starting bid on /admin/commerce/auctions, players bid credits and Titan keeps the winning bid. Works with or without auctions of players. Off hides them and refuses new ones and bids; auctions that already run still end on time and the winner gets the item.",
	},
	bingo: {
		default: false,
		description:
			"Bingo on /arcade/bingo (18+): a draw every half hour with one free card each and more for Lucky Coins, and a line in the chat of all game servers before a draw and with its winners. Off hides the pages and gives out no cards; a draw with cards in it is still played to its end and paid.",
	},
	roulette: {
		default: false,
		description:
			"Roulette on /arcade/roulette (18+): three tables with one shared round each, played with Lucky Coins. Off hides the pages and refuses new bets; a round with bets in it is still spun and paid.",
	},
	blackjack: {
		default: false,
		description:
			"Blackjack on /arcade/blackjack (18+): three tables with up to seven players each against the dealer, played with Lucky Coins. Off hides the pages and refuses new bets and moves; a round with bets in it is still played to its end and paid.",
	},
	poker: {
		default: false,
		description:
			"Poker on /arcade/poker (18+): No Limit Texas Hold'em at three tables with six seats each, played between players with Lucky Coins. The house takes nothing. Off hides the pages and gives every coin on the tables back; a player can also still leave a table.",
	},
	crash: {
		default: false,
		description:
			"Crash on /arcade/crash (18+): three tables with one shared round each, played with Lucky Coins. Off hides the pages and refuses new bets; a round that runs can still be cashed out and ends as always.",
	},
	rhythm: {
		default: false,
		description:
			"Hold the Beat on /arcade/rhythm (18+): a rhythm game of 40 seconds, played with Lucky Coins, and free to practise. Off hides the pages and refuses new rounds; a round that runs can still be finished and is paid.",
	},
} as const satisfies Record<string, FeatureFlagDefinition>;

export type FeatureFlagKey = keyof typeof FEATURE_FLAGS;

/** Every registered key, in registry order. */
export const FEATURE_FLAG_KEYS = Object.keys(FEATURE_FLAGS) as FeatureFlagKey[];

/** `{ [key]: boolean }` for every registered flag (`GET /api/core/flags`). */
export type FeatureFlags = Record<FeatureFlagKey, boolean>;

export const isFeatureFlagKey = (key: unknown): key is FeatureFlagKey =>
	typeof key === "string" && Object.hasOwn(FEATURE_FLAGS, key);

/**
 * The game plugins of the features that are off, without `.smx`. Only a clear
 * `false` switches one off: a value that is missing changes nothing.
 */
export const pluginsOffByFlags = (flags: FeatureFlags): string[] =>
	FEATURE_FLAG_KEYS.flatMap((key) => {
		const { plugin }: FeatureFlagDefinition = FEATURE_FLAGS[key];
		return plugin && flags[key] === false ? [plugin] : [];
	});

/** The registry defaults, used when nothing is stored (and by clients before the first read). */
export function defaultFeatureFlags(): FeatureFlags {
	return Object.fromEntries(
		FEATURE_FLAG_KEYS.map((key) => [key, FEATURE_FLAGS[key].default])
	) as FeatureFlags;
}

/**
 * The registry defaults overlaid with an answer of `GET /api/core/flags`: a
 * flag the answer does not hold (older server, failed read) keeps its default.
 */
export function overlayFeatureFlags(data: unknown): FeatureFlags {
	const flags = defaultFeatureFlags();
	if (data === null || typeof data !== "object") {
		return flags;
	}
	for (const key of FEATURE_FLAG_KEYS) {
		const value = (data as Record<string, unknown>)[key];
		if (typeof value === "boolean") {
			flags[key] = value;
		}
	}
	return flags;
}

/** One flag as the admin page lists it (`GET /api/admin/flags`). */
export interface AdminFeatureFlag<D = string> {
	default: boolean;
	description: string;
	enabled: boolean;
	key: FeatureFlagKey;
	/** Null while the flag was never set (the default applies). */
	updatedAt: D | null;
	updatedBy: string | null;
}
