// The Arcade Campaign (titantf/titan#989): challenges the website counts from
// skill-game play (@hype/contracts/arcade-tasks: Titan Farm harvests, Fort
// Fortune landmarks, floors of The Climb; never luck or gambling games). Kept
// apart from SEASON_PACKS, whose challenges are all sent by game plugins
// (scripts/game/season-challenges.test.ts); the same
// `challenges-ensure-season-pack` job creates it once, after the
// `law-ensure-mode-modules` job made its law_modules rows. It never ends.
import type { SeasonPack } from "./season-pack";

/** Store items of the set bonus (legacy ids). */
const XP_ITEM = 2302;
const GEMS_ITEM = 2303;

export const ARCADE_PACK: SeasonPack = {
	category: "Arcade",
	challenges: [
		{
			description: "Harvest 50 crops in Titan Farm.",
			module: "arcade_harvest",
			name: "Green Thumb",
			points: 50,
		},
		{
			description: "Finish 10 landmarks in Fort Fortune.",
			module: "arcade_landmark",
			name: "Master Builder",
			points: 10,
		},
		{
			description: "Reach floor 20 in one run of The Climb.",
			module: "arcade_climb_reach",
			name: "Sky High",
			points: 20,
		},
		{
			description: "Climb 300 floors in The Climb.",
			module: "arcade_climb_floor",
			name: "Long Way Up",
			points: 300,
		},
	],
	description:
		"Play the arcade: grow crops, build Fort Fortune and climb. Finish all four for 10,000 XP and 500 Gems.",
	expiresAt: null,
	key: "arcade",
	name: "Arcade Regular",
	plusMonths: 0,
	rewards: [
		{ itemLegacyId: XP_ITEM, quantity: 10_000 },
		{ itemLegacyId: GEMS_ITEM, quantity: 500 },
	],
	unlockAt: new Date("2026-12-21T00:00:00Z"),
};
