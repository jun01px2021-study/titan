// Real Nightmare (titantf/titan#362): three Halloween packs, open from
// 1 October to the end of 7 November 2027 UTC, the days of the shared holiday
// calendar (@hype/game-contract `activeHolidays`). They show a week ahead
// (./season-preview.ts). All goals count on any Titan server but the pumpkin
// one, which is MvM: during Halloween the robots' bomb there is a pumpkin
// (titan-mvm/wave.sp).
//
// The counters: souls and skeletons (titan-law/misc.sp), supply chests, which
// are coffins at Halloween, gravestone fragments of a supply drop, gargoyles
// and tombstones (titan-supply/halloween.sp), Merasmus and MONOCULUS, on maps
// and in MvM waves (titan-seasonal/boss.sp). The season pack job
// (`challenges-ensure-season-pack`, season-pack.ts) makes each pack once;
// after that it is staff's.
import type { LawFilter } from "@hype/game-contract";

import type { SeasonPack, SeasonReward } from "./season-pack";

/** Store items of the set bonus (legacy ids). */
const XP_ITEM = 2302;
const GEMS_ITEM = 2303;
const CHEST_ITEM = 2518;

const MVM: LawFilter = { gamemodes: { any: ["*mvm*"] }, v: 1 };

const rewards = (xp: number, gems: number, chests: number): SeasonReward[] => [
	{ itemLegacyId: XP_ITEM, quantity: xp },
	{ itemLegacyId: GEMS_ITEM, quantity: gems },
	{ itemLegacyId: CHEST_ITEM, quantity: chests },
];

/** What all three parts share. */
const HALLOWEEN_2027 = {
	category: "Halloween",
	expiresAt: new Date("2027-11-08T00:00:00Z"),
	image: "/landing/scenes/halloween.webp",
	plusMonths: 0,
	unlockAt: new Date("2027-10-01T00:00:00Z"),
} as const;

export const REAL_NIGHTMARE_1: SeasonPack = {
	...HALLOWEEN_2027,
	challenges: [
		{
			description: "Collect 100 souls.",
			module: "collect_soul",
			name: "Soul Collector",
			points: 100,
		},
		{
			description:
				"Defend the base from the pumpkin bomb: eliminate 20 robots that carry it in Mann vs. Machine.",
			filter: MVM,
			module: "kill_bomb_carrier",
			name: "Pumpkin Guard",
			points: 20,
		},
		{
			description: "Search 3 supply chests. At Halloween they are coffins.",
			module: "supply_chest",
			name: "Coffin Opener",
			points: 3,
		},
	],
	description:
		"The dead are restless: collect souls, keep the pumpkin bomb away and open coffins. Finish all three for 10,000 XP, 500 Gems and a Chest.",
	key: "real-nightmare-1-2027",
	name: "Real Nightmare: Part 1",
	rewards: rewards(10_000, 500, 1),
};

export const REAL_NIGHTMARE_2: SeasonPack = {
	...HALLOWEEN_2027,
	challenges: [
		{
			description:
				"Collect 10 gargoyles. One comes up somewhere on the map every few minutes.",
			module: "collect_gargoyle",
			name: "Heart of Stone",
			points: 10,
		},
		{
			description:
				"Collect 10 tombstones. One comes up somewhere on the map every few minutes.",
			module: "collect_tombstone",
			name: "Grave Robber",
			points: 10,
		},
		{
			description:
				"Collect 10 supply drop fragments. At Halloween they are gravestones.",
			module: "supply_drop_fragment",
			name: "Broken Graves",
			points: 10,
		},
	],
	description:
		"Something climbs out of the graveyard: collect gargoyles, tombstones and gravestone fragments. Finish all three for 15,000 XP, 750 Gems and a Chest.",
	key: "real-nightmare-2-2027",
	name: "Real Nightmare: Part 2",
	rewards: rewards(15_000, 750, 1),
};

export const REAL_NIGHTMARE_3: SeasonPack = {
	...HALLOWEEN_2027,
	challenges: [
		{
			description: "Destroy 75 skeletons.",
			module: "kill_skeleton",
			name: "Bone Collector",
			points: 75,
		},
		{
			description: "Be there when Merasmus is defeated, 3 times.",
			module: "defeat_merasmus",
			name: "Wizard Hunt",
			points: 3,
		},
		{
			description: "Be there when MONOCULUS is defeated, 3 times.",
			module: "defeat_monoculus",
			name: "Eye for an Eye",
			points: 3,
		},
	],
	description:
		"Face the nightmare itself: destroy skeletons and bring down Merasmus and MONOCULUS. Finish all three for 25,000 XP, 1,500 Gems and 2 Chests.",
	key: "real-nightmare-3-2027",
	name: "Real Nightmare: Part 3",
	rewards: rewards(25_000, 1500, 2),
};
