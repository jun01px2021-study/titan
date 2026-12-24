// What every weekly pack has in common (titantf/titan#751, #1908): the reward of
// a goal and of the pack, the early price, the picture's address, and the
// filters its goals share. The weeks themselves are in ./weekly-packs.ts.
import type { LawFilter } from "@hype/game-contract";

import type { SeasonChallenge, SeasonPack } from "./season-pack";

/** Store items (legacy ids). */
const XP_ITEM = 2302;
const GEMS_ITEM = 2303;

/** The price of a weekly pack before its free day. */
const EARLY_PRICE = 500;
const GOAL_XP = 15_000;
const PACK_GEMS = 1000;

export const MVM: LawFilter = { gamemodes: { any: ["*mvm*"] }, v: 1 };

export const ROBOTS = { kind: "robot", sameTeam: false, self: false } as const;

/** Any enemy in any mode, player or robot (see new-year-pack.ts). */
export const ANY_ENEMY: LawFilter = {
	gamemodes: { any: ["*"] },
	target: { sameTeam: false, self: false },
	v: 1,
};

/** Only while the player is a Spy. */
export const SPY_ONLY: LawFilter = { self: { classes: ["spy"] }, v: 1 };

interface Week {
	challenges: SeasonChallenge[];
	/** Free for everyone from then on. Unset: from the first day. */
	freeAt?: string;
	/** Its theme, in one line. */
	line: string;
	number: number;
	theme: string;
}

/** One weekly pack: its price, rewards, picture and dates are the same rule. */
export const week = ({
	challenges,
	freeAt,
	line,
	number,
	theme,
}: Week): SeasonPack => ({
	category: "Weekly Challenges",
	challenges: challenges.map((c) => ({
		...c,
		rewards: [{ itemLegacyId: XP_ITEM, quantity: GOAL_XP }],
	})),
	description: `${line} Each goal pays 15,000 XP, and all seven pay 1,000 Gems.`,
	expiresAt: null,
	...(freeAt ? { freeAt: new Date(freeAt), gemPrice: EARLY_PRICE } : {}),
	image: `/art/challenges/weekly/week-${number}.webp`,
	key: `week-${number}`,
	name: `Week ${number}: ${theme}`,
	plusMonths: 0,
	rewards: [{ itemLegacyId: GEMS_ITEM, quantity: PACK_GEMS }],
	unlockAt: new Date("2026-12-23T16:00:00Z"),
});
