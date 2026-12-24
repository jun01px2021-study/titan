// What a Strange item of a TF2 loadout counts by itself (#1911), as TF2 has it
// per item: a Medi Gun its ÜberCharges, a Sapper the buildings it sapped, a
// watch the seconds cloaked, a hat the points scored, most weapons their kills.
// With TF2's own numbers (kill_eater_score_types), words and ranks. Only what
// Titan's servers count is listed; the counting is in the titan-tf2loadout
// plugin. Strange Parts come on top of it (./strange-parts.ts).
//
// No zod here: client components read this file.

import { STRANGE_RANKS, type StrangeRank } from "./strange";
import { strangePartsOf } from "./strange-parts";

/** TF2's number of kills on players. */
export const KILLS = 0;

/** What TF2 calls each number on an item. */
const COUNTER_NAMES: ReadonlyMap<number, string> = new Map([
	[KILLS, "Kills"],
	[1, "Übers"],
	[2, "Kill Assists"],
	[3, "Sentry Kills"],
	[4, "Sodden Victims"],
	[5, "Spies Shocked"],
	[6, "Heads Taken"],
	[7, "Humiliations"],
	[9, "Deaths Feigned"],
	[24, "Buildings Sapped"],
	[25, "Tickle Fights Won"],
	[26, "Opponents Flattened"],
	[50, "Food Items Eaten"],
	[51, "Banners Deployed"],
	[58, "Seconds Cloaked"],
	[60, "Teammates Teleported"],
	[64, "Points Scored"],
	[65, "Double Donks"],
	[66, "Teammates Whipped"],
	[86, "Wrangled Sentry Kills"],
]);

/** Kills under another name: the count is the weapon's `kills`. */
const NAMED_KILLS: ReadonlySet<number> = new Set([KILLS, 6, 7, 26]);

export const isKillCounter = (type: number): boolean => NAMED_KILLS.has(type);

/** The counters that are no kills: each has a count of its own. */
export const OWN_COUNTERS: readonly number[] = [...COUNTER_NAMES.keys()].filter(
	(type) => !isKillCounter(type)
);

/** "Buildings Sapped", or undefined for a number Titan does not count. */
export const counterName = (type: number): string | undefined =>
	COUNTER_NAMES.get(type);

const POINTS = 64;

/** Items by what they count, the main counter first: that one gives the rank. */
const ITEM_COUNTERS: readonly (readonly [
	types: readonly number[],
	items: readonly number[],
])[] = [
	// Medi Guns, and the Kritzkrieg
	[
		[1, 2],
		[
			29, 211, 411, 663, 796, 805, 885, 894, 903, 912, 961, 970, 998, 15_008,
			15_010, 15_025, 15_039, 15_050, 15_078, 15_097, 15_120, 15_121, 15_122,
			15_145, 15_146,
		],
	],
	[[2, 1], [35]],
	// Wrenches, and the Southern Hospitality
	[
		[3, KILLS],
		[
			7, 142, 197, 329, 662, 795, 804, 884, 893, 902, 911, 960, 969, 15_073,
			15_074, 15_075, 15_114, 15_139, 15_140, 15_156,
		],
	],
	[[KILLS, 3], [155]],
	// Jarate and Mad Milk, the Razorback
	[[4], [58, 222, 1083, 1105, 1121]],
	[[5], [57]],
	// Eyelanders, Holy Mackerels, the Mantreads
	[[6], [132, 266, 482, 1082]],
	[[7], [221, 572, 999]],
	[[26], [444]],
	// Watches, and the Dead Ringer
	[[58], [30, 60, 212, 297, 947, 1205]],
	[[9], [59]],
	[[24], [735, 736, 810, 831, 933, 1080, 1102]],
	[[25, KILLS], [656]],
	// Food and drinks, banners
	[[50], [42, 46, 159, 163, 311, 1002, 1145, 1190]],
	[[51], [129, 226, 354, 1001]],
	// The Construction PDA; TF2's third one, health from dispensers, is not counted
	[
		[3, 60],
		[25, 737],
	],
	[[KILLS, 65], [996]],
	[[KILLS, 66], [447]],
	[[86], [140, 1086, 30_668]],
	// Hats that count gifts and sentry kills in TF2
	[[], [519, 655]],
];

const COUNTERS_OF: ReadonlyMap<number, readonly number[]> = new Map(
	ITEM_COUNTERS.flatMap(([types, items]) =>
		items.map((item) => [item, types] as const)
	)
);

export interface CountingItem {
	/** The number the item has in the game (`gameDefindex`). */
	defindex: number;
	/** Its slot in a loadout. */
	slot: string;
}

const BY_SLOT: Readonly<Record<string, readonly number[]>> = {
	cosmetic: [POINTS],
	melee: [KILLS],
	primary: [KILLS],
	secondary: [KILLS],
};

/** What a Strange one counts by itself, the main counter first; empty for an
 * item that counts nothing here (a taunt). */
export const strangeCounters = ({
	defindex,
	slot,
}: CountingItem): readonly number[] =>
	COUNTERS_OF.get(defindex) ?? BY_SLOT[slot] ?? [];

/** The Strange Parts of a Strange weapon. Its owner picked none yet: robots, on
 * a weapon that kills. */
export const strangeItemParts = (
	item: CountingItem & { parts?: readonly number[] }
): readonly number[] =>
	item.parts ??
	(strangeCounters(item).some(isKillCounter) ? strangePartsOf(undefined) : []);

/* Ranks: TF2 gives some counters steps, or names, of their own. */

const ranks = (
	names: readonly string[],
	steps: readonly number[]
): readonly StrangeRank[] =>
	names.map((name, index) => ({ from: [0, ...steps][index] ?? 0, name }));

const SAPPER_NAMES = [
	"Strange",
	"Unremarkable",
	"Scarcely Shocking",
	"Mildly Magnetizing",
	"Somewhat Inducting",
	"Unfortunate",
	"Notably Deleterious",
	"Sufficiently Ruinous",
	"Truly Conducting",
	"Spectacularly Pseudoful",
	"Ion-Spattered",
	"Wickedly Dynamizing",
	"Positively Plasmatic",
	"Totally Ordinary",
	"Circuit-Melting",
	"Nullity-Inducing",
	"Server-Clearing",
	"Epic",
	"Legendary",
	"Australian",
	"Mann Co. Select",
];
const MANTREADS_NAMES = [
	"Strange",
	"Broken-In",
	"Scarcely Worn",
	"Mildly Minatory",
	"Crushingly Crushing",
	"Inauspicious",
	"Profoundly Penumbric",
	"Sufficiently Eclipsing",
	"Truly Tenebrific",
	"Spectacularly Fell",
	"Fashion-Splattered",
	"Wicked Stinky",
	"Positively Planar",
	"Totally Comfortable",
	"Face-Flattening",
	"Rage-Inducing",
	"Server-Clearing",
	"Epic",
	"Legendary",
	"Australian",
	"Hale's Custom",
];
const HAT_NAMES = [
	"Strange",
	"Ragged",
	"Tacky",
	"Secondhand",
	"Odious",
	"Garish",
	"Comfortable",
	"Dapper",
	"Sharp",
	"Fancy",
	"Fancy Shmancy",
	"Fashionable",
	"Glamorous",
	"Posh",
	"Fabulous",
	"Stunning",
	"Epic",
	"Legendary",
	"Australian",
	"Mann Co. Select",
	"Mannceaux Signature Collection",
];
const HOLIDAY_PUNCH_NAMES = [
	"Strange",
	"Unremarkable",
	"Almost Amusing",
	"Mildly Mirthful",
	"Somewhat Droll",
	"Thigh-Slapping",
	"Notably Cheery",
	"Sufficiently Wry",
	"Truly Feared",
	"Spectacularly Jocular",
	"Riotous",
	"Wicked Funny",
	"Totally Unamusing",
	"Positively Persiflagious",
	"Frown-Annihilating",
	"Grin-Inducing",
	"Server-Clearing",
	"Epic",
	"Legendary",
	"Australian",
	"Mann Co. Select",
];
const FEW_STEPS = [
	1, 3, 5, 7, 10, 14, 18, 23, 28, 35, 50, 75, 99, 100, 150, 250, 500, 750, 784,
	850,
];

const RANKS_OF: ReadonlyMap<number, readonly StrangeRank[]> = new Map([
	[
		5,
		ranks(
			STRANGE_RANKS.map((rank) => rank.name),
			FEW_STEPS
		),
	],
	[
		24,
		ranks(
			SAPPER_NAMES,
			[
				3, 9, 15, 21, 30, 42, 54, 69, 84, 105, 150, 225, 299, 300, 450, 750,
				1500, 2250, 2345, 2550,
			]
		),
	],
	[
		25,
		ranks(
			HOLIDAY_PUNCH_NAMES,
			[
				10, 25, 45, 70, 100, 135, 175, 225, 275, 350, 500, 749, 750, 1000, 1500,
				2500, 5000, 7500, 7923, 8500,
			]
		),
	],
	[26, ranks(MANTREADS_NAMES, FEW_STEPS)],
	[
		58,
		ranks(
			SAPPER_NAMES,
			[
				200, 500, 900, 1337, 2000, 2700, 3500, 4500, 5500, 7000, 9000, 12_000,
				16_000, 21_337, 35_000, 58_007, 90_000, 120_000, 140_000, 160_000,
			]
		),
	],
	[
		POINTS,
		ranks(
			HAT_NAMES,
			[
				15, 30, 50, 75, 100, 135, 175, 250, 375, 500, 725, 1000, 1500, 2000,
				2750, 4000, 5500, 7500, 10_000, 15_000,
			]
		),
	],
]);

/** The ranks an item with this main counter goes through, lowest first. */
export const counterRanks = (type: number): readonly StrangeRank[] =>
	RANKS_OF.get(type) ?? STRANGE_RANKS;

/** "Circuit-Melting", for this many of the main counter. */
export const counterRank = (type: number, count: number): string =>
	counterRanks(type).findLast((rank) => count >= rank.from)?.name ?? "Strange";

/** The rank after this count, or null at the last one. */
export const nextCounterRank = (
	type: number,
	count: number
): StrangeRank | null =>
	counterRanks(type).find((rank) => rank.from > count) ?? null;
