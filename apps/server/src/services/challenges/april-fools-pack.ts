// April Fools 2027 (titantf/titan#386): a free set of joke contracts, open
// from 1 to 8 April in UTC. Those are the days the game servers play April
// Fools themselves (`activeHolidays` of @hype/game-contract, titan-seasonal):
// the supply drop is a bomb then, and the first contract is about it. All five
// can be done alone and on any day of it.
//
// Rewards are paid the moment a contract or the pack is finished, so nothing is
// left to claim when it closes. The `challenges-ensure-season-pack` job makes
// it once; after that it is staff's, like any other campaign.
import type { LawFilter } from "@hype/game-contract";

import type { SeasonPack } from "./season-pack";

/** Store items of the set bonus (legacy ids; inventory/released-items.ts). */
const XP_ITEM = 2302;
const GEMS_ITEM = 2303;
/** Confetti and party horns on every kill for the rest of the map. */
const PARTY_POPPER = 3994;
/** A tiny head for everyone on the server. */
const DEFLATOR = 3995;
/** The whole warning of a Nuke, then confetti. */
const DUD_NUKE = 3996;

const SNIPER = "/landing/scenes/sniper.webp";

/** Any enemy in any mode, player or robot (as in ./new-year-pack.ts). */
const ANY_ENEMY: LawFilter = {
	gamemodes: { any: ["*"] },
	target: { sameTeam: false, self: false },
	v: 1,
};

export const APRIL_FOOLS_2027: SeasonPack = {
	banner: SNIPER,
	category: "Arcade",
	challenges: [
		{
			description:
				"Someone swapped the supply drop for a bomb. Deal 2,000 damage to supply drops before they go off.",
			module: "damage_supplydrop",
			name: "This Is Not a Supply Drop",
			points: 2000,
		},
		{
			description:
				"The floor is lava. Earn 300 points by moving through the air: every half second counts 1 point.",
			module: "distance_air",
			name: "The Floor Is Lava",
			points: 300,
		},
		{
			description: "Pick up 40 health kits. An apple a day was not enough.",
			module: "use_healthkit",
			name: "Free Samples",
			points: 40,
		},
		{
			description:
				"Assist in eliminating 25 players or robots, in any mode, and let someone else take the credit.",
			filter: ANY_ENEMY,
			module: "assist",
			name: "Group Project",
			points: 25,
		},
		{
			description:
				"Play for 45 minutes on any server, in any mode. Just one more round, you said.",
			module: "play_time",
			name: "I Was About to Log Off",
			points: 45,
		},
	],
	description:
		"Five contracts nobody should take seriously, from 1 to 8 April. Finish them all for a Dud Nuke, 2 Deflators, 2 Party Poppers, 10,000 XP and 500 Gems. The rewards are real.",
	// The end of 8 April, UTC.
	expiresAt: new Date("2027-04-09T00:00:00Z"),
	image: SNIPER,
	key: "april-fools-2027",
	name: "April Fools 2027",
	plusMonths: 0,
	rewards: [
		{ itemLegacyId: DUD_NUKE, quantity: 1 },
		{ itemLegacyId: DEFLATOR, quantity: 2 },
		{ itemLegacyId: PARTY_POPPER, quantity: 2 },
		{ itemLegacyId: XP_ITEM, quantity: 10_000 },
		{ itemLegacyId: GEMS_ITEM, quantity: 500 },
	],
	// The start of 1 April, UTC.
	unlockAt: new Date("2027-04-01T00:00:00Z"),
};
