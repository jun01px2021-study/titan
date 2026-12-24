// How a player gets a flair item (`source` on a catalogue entry): bought in
// the shop for credits, earned by battle pass levels, achievements and
// contracts, the reward of a season's challenge pack, given on a birthday,
// or a legacy medal from the Titan 2 roster. Shop prices, the earned table and the
// plain-words text for each source live here and nowhere else.

import { birthdayHatText } from "./flair-birthday";
import type { ItemQuality } from "./items";
import { compactCents, fullNumber } from "./number-format";

/**
 * Shop prices in credit cents, by item quality. One credit hour of play is
 * 600 cents (the Wardrobe's `CREDIT_CENTS_PER_HOUR`), so a Common item is
 * about 5 hours of earning and a Rare one about 25.
 */
export const FLAIR_SHOP_CENTS = {
	Common: 3000,
	Epic: 36_000,
	Legendary: 60_000,
	Rare: 15_000,
	Uncommon: 6000,
} as const satisfies Partial<Record<ItemQuality, number>>;

/** Shop price of a quality (higher qualities than Legendary cost as much). */
export const flairShopCents = (quality: ItemQuality): number =>
	(FLAIR_SHOP_CENTS as Partial<Record<ItemQuality, number>>)[quality] ??
	FLAIR_SHOP_CENTS.Legendary;

/**
 * Prices of a theme's bundle (#1850), by quality: the theme and its five
 * pieces together. Each of the six costs its quality's price alone, so the
 * bundle costs more than one of them and much less than all six.
 */
export const THEME_BUNDLE_CENTS = {
	Epic: 48_000,
	Legendary: 90_000,
	Mythic: 150_000,
	Rare: 24_000,
	Uncommon: 12_000,
} as const satisfies Partial<Record<ItemQuality, number>>;

/** Price of a theme's bundle (a quality without one costs as a Legendary). */
export const themeBundleCents = (quality: ItemQuality): number =>
	(THEME_BUNDLE_CENTS as Partial<Record<ItemQuality, number>>)[quality] ??
	THEME_BUNDLE_CENTS.Legendary;

/** Lifetime numbers an achievement item can ask for. */
export const FLAIR_STATS = [
	"kills",
	"assists",
	"deaths",
	"roundsWon",
	"questsCompleted",
	"level",
] as const;
export type FlairStat = (typeof FLAIR_STATS)[number];

/**
 * How a player gets an item. Only `shop` items are bought. The goal sources
 * (`playtime`, `battlepass`, `achievement`, `contract`) are earned and given
 * by the server when the player opens their flair (or equips the item) and
 * meets the goal. Earned items are kept for good.
 *
 * - `shop`: bought in the Shop with credits (a Site Look item, ./site-items).
 * - `playtime`: free after `hours` hours played on titan servers, in total. No
 *   item uses it since #438: those are sold in the Shop now.
 * - `battlepass`: reach `level` in a battle pass that is running.
 * - `achievement`: reach `goal` in a lifetime number (kills, level, ...).
 * - `contract`: finish `count` contracts, in total.
 * - `season`: earned by finishing the season's challenge pack while it is open
 *   (see `season` on the item and the pack's set bonus,
 *   apps/server/src/services/challenges/season-pack.ts).
 * - `birthday`: the birthday hat of `year`, given on the player's birthday.
 * - `event`: earned in a site event (`label`, for example "Defeat the 7
 *   Legends"), given by that event's server code only and never sold. Listed
 *   only to players who own it (./flair-listing).
 * - `legacy`: a legacy medal, held when the Titan 2 roster says so.
 * - `workshop`: a look a player designed (#1630, ./flair-piece). `made` is an
 *   accepted Workshop item, sold like any item at the price staff gave it; the
 *   other is the player's own design, worn with Titan+ and never an item.
 */
export type FlairSource =
	| { cents: number; kind: "shop" }
	| { hours: number; kind: "playtime" }
	| { kind: "battlepass"; level: number }
	| { goal: number; kind: "achievement"; stat: FlairStat }
	| { count: number; kind: "contract" }
	| { kind: "season"; label: string }
	| { kind: "birthday"; year: number }
	| { kind: "event"; label: string }
	| { kind: "legacy" }
	| { kind: "workshop"; made: boolean };
export type FlairSourceKind = FlairSource["kind"];

export const FLAIR_SOURCE_KINDS: readonly FlairSourceKind[] = [
	"shop",
	"playtime",
	"battlepass",
	"achievement",
	"contract",
	"season",
	"birthday",
	"event",
	"legacy",
	"workshop",
];

/** A source in a few words, for filters and badges. */
export const FLAIR_SOURCE_LABEL: Record<FlairSourceKind, string> = {
	achievement: "Achievement",
	battlepass: "Battle pass",
	birthday: "Birthday",
	contract: "Contracts",
	event: "Event reward",
	legacy: "Legacy medal",
	playtime: "Play time",
	season: "Season reward",
	shop: "Shop",
	workshop: "Workshop",
};

/** Sources the server gives once the player meets a goal (./earn.ts on the server). */
export type EarnedFlairSource = Extract<
	FlairSource,
	{ kind: "achievement" | "battlepass" | "contract" | "playtime" }
>;

/** True for a goal source: earned by play, not bought, gifted or held. */
export const isEarnedFlairSource = (
	source: FlairSource
): source is EarnedFlairSource =>
	source.kind === "playtime" ||
	source.kind === "battlepass" ||
	source.kind === "achievement" ||
	source.kind === "contract";

const STAT_GOAL: Record<FlairStat, [string, string]> = {
	assists: ["Get", "assists"],
	deaths: ["Die", "times"],
	kills: ["Get", "kills"],
	level: ["Reach level", ""],
	// Quests are retired (#1331): the goal counts contracts, legacy quests included.
	questsCompleted: ["Finish", "contracts"],
	roundsWon: ["Win", "rounds"],
};

// Goals stay exact ("Get 25,000 kills"): a player needs the real target.
const count = (n: number) => fullNumber(n);

/** Credit cents as the site writes credits: "$30.00 credits", "$12.3K credits". */
export const formatFlairCredits = (cents: number): string =>
	`${compactCents(cents)} credits`;

/** The goal of an earned item, short enough for a tile ("Play 50 h"). */
export function flairSourceShort(source: FlairSource): string {
	switch (source.kind) {
		case "shop":
			return formatFlairCredits(source.cents).replace(" credits", "");
		case "playtime":
			return `Play ${count(source.hours)} h`;
		case "battlepass":
			return `Pass level ${source.level}`;
		case "achievement": {
			const [verb, noun] = STAT_GOAL[source.stat];
			return `${verb} ${count(source.goal)}${noun ? ` ${noun}` : ""}`;
		}
		case "contract":
			return `${count(source.count)} contract${source.count === 1 ? "" : "s"}`;
		case "birthday":
			return `Birthday ${source.year}`;
		case "legacy":
			return "Legacy medal";
		case "event":
			return "Event reward";
		case "workshop":
			return source.made ? "Workshop" : "Your design";
		default:
			return "Season reward";
	}
}

/** How to get an item, in one plain sentence. */
export function flairSourceText(source: FlairSource): string {
	switch (source.kind) {
		case "shop":
			return `Sold in the Shop for ${formatFlairCredits(source.cents)}.`;
		case "playtime":
			return `Play ${count(source.hours)} hours on Titan servers in total and it is yours, free.`;
		case "battlepass":
			return `Reach level ${source.level} in the battle pass that is running.`;
		case "achievement": {
			const [verb, noun] = STAT_GOAL[source.stat];
			return `Achievement: ${verb.toLowerCase()} ${count(source.goal)}${noun ? ` ${noun}` : ""}, in total.`;
		}
		case "contract":
			return `Finish ${count(source.count)} contract${source.count === 1 ? "" : "s"}, in total.`;
		case "birthday":
			return birthdayHatText(source.year);
		case "legacy":
			return "A legacy medal for Titan 2 players: it is yours when the Titan 2 roster lists your account.";
		case "event":
			return `Earned in ${source.label}. It is never sold.`;
		case "workshop":
			return source.made
				? "Made by a player in the Item Designer and sold like any other item."
				: "Your own design. It shows while your Titan+ runs.";
		default:
			return `The ${source.label} season reward: finish the season's campaign contract while it runs and it is yours to keep.`;
	}
}

/**
 * Earned items, by id. Every item not named here (and not a season item, a
 * medal or a birthday hat) is sold in the shop at its quality's price.
 */
export const EARNED_SOURCES: Readonly<Record<string, FlairSource>> = {
	// Battle pass level, in a pass that is running.
	"name-shine": { kind: "battlepass", level: 3 },
	"hat-hard-hat": { kind: "battlepass", level: 5 },
	"frame-ember": { kind: "battlepass", level: 10 },
	"hat-field-helmet": { kind: "battlepass", level: 15 },
	"backdrop-hex": { kind: "battlepass", level: 20 },
	"plate-scan": { kind: "battlepass", level: 25 },
	"hat-bearskin": { kind: "battlepass", level: 30 },
	"backdrop-circuit": { kind: "battlepass", level: 35 },
	"effect-snow": { kind: "battlepass", level: 40 },
	"effect-shooting-stars": { kind: "battlepass", level: 45 },
	"hat-propeller": { kind: "battlepass", level: 50 },
	// Achievements: lifetime numbers.
	"backdrop-caution": { goal: 1000, kind: "achievement", stat: "kills" },
	"backdrop-rivals": { goal: 5000, kind: "achievement", stat: "kills" },
	"backdrop-flames": { goal: 25_000, kind: "achievement", stat: "kills" },
	"hat-head-mirror": { goal: 500, kind: "achievement", stat: "assists" },
	"hat-halo": { goal: 2500, kind: "achievement", stat: "assists" },
	"hat-foil-hat": { goal: 1000, kind: "achievement", stat: "deaths" },
	"frame-laurel": { goal: 500, kind: "achievement", stat: "roundsWon" },
	"hat-mortarboard": {
		goal: 50,
		kind: "achievement",
		stat: "questsCompleted",
	},
	"effect-storm": { goal: 250, kind: "achievement", stat: "questsCompleted" },
	"name-spectrum": { goal: 25, kind: "achievement", stat: "level" },
	"plate-spectrum": { goal: 50, kind: "achievement", stat: "level" },
	"hat-crown": { goal: 100, kind: "achievement", stat: "level" },
	// Contracts finished, in total.
	"name-glow": { count: 1, kind: "contract" },
	"hat-pith-helmet": { count: 5, kind: "contract" },
	"backdrop-blueprint": { count: 10, kind: "contract" },
	"plate-grid": { count: 15, kind: "contract" },
	"hat-antlers": { count: 25, kind: "contract" },
	"banner-searchlights": { count: 35, kind: "contract" },
	"frame-spectrum": { count: 50, kind: "contract" },
	"effect-aurora": { count: 75, kind: "contract" },
	"hat-horned-helm": { count: 100, kind: "contract" },
};

/** Ids named in the earned table (tests check each one is in the catalogue). */
export const EARNED_FLAIR_IDS: readonly string[] = Object.keys(EARNED_SOURCES);
