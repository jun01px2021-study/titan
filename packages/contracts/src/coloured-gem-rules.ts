// Coloured gems (#184): red, blue, green and yellow gems are earned by playing
// only. This file is the one place for what each colour is for, how many a
// thing pays, the daily limit, the change rate and what each colour buys.
//
// They are never sold, traded, gifted or staked, and never become gems, credits
// or Lucky Coins: gems have a real-money price, so a way from one to the other
// would be a way around the rules for withdrawing gems. The wallet keeps them
// apart (`applyColouredGems` in @hype/db/lib/wallet). What they buy is earned
// Flair, which can't be traded, gifted, staked or put on the Market either.
// Zod-free; the request and answer shapes are in ./coloured-gems.
export const GEM_COLOURS = ["red", "blue", "green", "yellow"] as const;
export type GemColour = (typeof GEM_COLOURS)[number];

/** The profile field and ledger currency of each colour. */
export const COLOURED_GEM_CURRENCIES = [
	"redgems",
	"bluegems",
	"greengems",
	"yellowgems",
] as const;
export type ColouredGemCurrency = (typeof COLOURED_GEM_CURRENCIES)[number];

/** This many gems of one colour change into one gem of another. */
export const COLOURED_GEM_CHANGE_RATE = 3;

/** The most gems of another colour one change makes. */
export const COLOURED_GEM_CHANGE_MAX = 1000;

export interface ColouredGemItem {
	/** Flair id (./flair-catalog), always an earned look. */
	readonly id: string;
	readonly price: number;
}

export interface ColouredGemRule {
	readonly currency: ColouredGemCurrency;
	/** The most a player earns of this colour per UTC day. */
	readonly dailyLimit: number;
	/** The fixed set this colour buys. An item is in one set only. */
	readonly items: readonly ColouredGemItem[];
	readonly name: string;
	/** What earns it, in one line. */
	readonly purpose: string;
}

export const COLOURED_GEMS: Record<GemColour, ColouredGemRule> = {
	blue: {
		currency: "bluegems",
		dailyLimit: 15,
		items: [
			{ id: "backdrop-hex", price: 60 },
			{ id: "hat-bearskin", price: 75 },
			{ id: "backdrop-rivals", price: 90 },
			{ id: "hat-head-mirror", price: 120 },
			{ id: "frame-laurel", price: 150 },
			{ id: "hat-halo", price: 180 },
		],
		name: "Blue gems",
		purpose: "Earned in player against player games",
	},
	green: {
		currency: "greengems",
		dailyLimit: 15,
		items: [
			{ id: "hat-propeller", price: 60 },
			{ id: "effect-snow", price: 75 },
			{ id: "hat-antlers", price: 90 },
			{ id: "name-shine", price: 120 },
			{ id: "effect-shooting-stars", price: 150 },
			{ id: "effect-aurora", price: 180 },
		],
		name: "Green gems",
		purpose: "Earned with the community and in events",
	},
	red: {
		currency: "redgems",
		dailyLimit: 15,
		items: [
			{ id: "hat-hard-hat", price: 60 },
			{ id: "backdrop-caution", price: 75 },
			{ id: "hat-field-helmet", price: 90 },
			{ id: "plate-scan", price: 120 },
			{ id: "backdrop-flames", price: 150 },
			{ id: "effect-storm", price: 180 },
		],
		name: "Red gems",
		purpose: "Earned in Mann vs. Machine",
	},
	yellow: {
		currency: "yellowgems",
		dailyLimit: 15,
		items: [
			{ id: "plate-grid", price: 60 },
			{ id: "hat-mortarboard", price: 75 },
			{ id: "backdrop-blueprint", price: 90 },
			{ id: "hat-pith-helmet", price: 120 },
			{ id: "banner-searchlights", price: 150 },
			{ id: "frame-ember", price: 180 },
		],
		name: "Yellow gems",
		purpose: "Earned with contracts",
	},
};

interface SourceRule {
	readonly amount: number;
	readonly colour: GemColour;
	/** The line in the wallet history. */
	readonly ledger: string;
	/**
	 * Reasons of the reward kernel (services/game/core/rewards.ts) that pay it.
	 * A source without one is paid where its own reward is.
	 */
	readonly reasons: readonly string[];
	/** What the player did, for the page. */
	readonly text: string;
}

/** Everything that pays coloured gems. Each is a thing done in play. */
export const COLOURED_GEM_SOURCES = {
	armageddon: {
		amount: 5,
		colour: "green",
		ledger: "Played during Armageddon",
		reasons: ["event:armageddon"],
		text: "Play during an Armageddon event",
	},
	communityWeek: {
		amount: 15,
		colour: "green",
		ledger: "Place in the community goal",
		reasons: [],
		text: "Get a reward for your place in the weekly community goal",
	},
	contract: {
		amount: 5,
		colour: "yellow",
		ledger: "Turned in a contract",
		reasons: [],
		text: "Turn in a contract",
	},
	dailyContract: {
		amount: 2,
		colour: "yellow",
		ledger: "Completed a daily contract",
		reasons: ["quests.completed"],
		text: "Complete a daily contract",
	},
	groupContract: {
		amount: 3,
		colour: "green",
		ledger: "Completed a group contract",
		reasons: ["groupquests.completed"],
		text: "Complete a group contract",
	},
	mvmMission: {
		amount: 3,
		colour: "red",
		ledger: "Finished an MvM mission",
		reasons: ["mvmRating"],
		text: "Finish an MvM mission with a rating",
	},
	mvmRecord: {
		amount: 5,
		colour: "red",
		ledger: "Set an MvM record",
		reasons: ["mvmRecord"],
		text: "Set an MvM record",
	},
	roundWon: {
		amount: 1,
		colour: "blue",
		ledger: "Won a round",
		reasons: [],
		text: "Win a round",
	},
	seasonalBoss: {
		amount: 5,
		colour: "green",
		ledger: "Defeated a seasonal boss",
		reasons: ["seasonal.boss.defeated"],
		text: "Help to defeat a seasonal boss",
	},
	teamContract: {
		amount: 3,
		colour: "yellow",
		ledger: "Completed a team contract",
		// The first two come from servers with an older plugin (#1251).
		reasons: [
			"sidequests.complete",
			"missions.complete",
			"teamcontracts.complete",
		],
		text: "Complete a team contract",
	},
} as const satisfies Record<string, SourceRule>;
export type ColouredGemSource = keyof typeof COLOURED_GEM_SOURCES;

/** The ledger reason of gems earned from `source`. */
export const colouredGemReason = (source: ColouredGemSource): string =>
	`coloured-gems.earn.${source}`;

const SOURCES = Object.entries(COLOURED_GEM_SOURCES) as [
	ColouredGemSource,
	SourceRule,
][];

const SOURCE_OF_REASON = new Map(
	SOURCES.flatMap(([source, rule]) =>
		rule.reasons.map((reason) => [reason, source] as const)
	)
);

/** The source a grant of the reward kernel stands for, or null: it pays none. */
export const colouredGemSourceOf = (reason: string): ColouredGemSource | null =>
	SOURCE_OF_REASON.get(reason) ?? null;

/** What pays `colour`, in the order of the page: the most first. */
export const colouredGemSources = (
	colour: GemColour
): { amount: number; source: ColouredGemSource; text: string }[] =>
	SOURCES.filter(([, rule]) => rule.colour === colour)
		.map(([source, { amount, text }]) => ({ amount, source, text }))
		.sort((a, b) => b.amount - a.amount || a.text.localeCompare(b.text));

/** The colour and price of an item coloured gems buy, or null. */
export function colouredGemOffer(
	itemId: string
): { colour: GemColour; price: number } | null {
	for (const colour of GEM_COLOURS) {
		const item = COLOURED_GEMS[colour].items.find(({ id }) => id === itemId);
		if (item) {
			return { colour, price: item.price };
		}
	}
	return null;
}

/** The UTC day (YYYY-MM-DD) the daily limits count `at` on. */
export const colouredGemDay = (at: Date): string =>
	at.toISOString().slice(0, 10);

/** The next midnight UTC: the daily limits start again. */
export const colouredGemReset = (at: Date): Date =>
	new Date(
		Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate() + 1)
	);
