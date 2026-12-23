// Santa Hat 2026 as a normal campaign (#1628): five contracts turned in while
// the Smissmas season runs, and the hat is the campaign's reward. The website
// counts the goal (./turn-in-goals.ts), so it is kept apart from SEASON_PACKS,
// whose goals are all sent by game plugins. The `challenges-ensure-season-pack`
// job makes it once; after that it is staff's, like any other campaign.
//
// It starts with the season, not on the day it was made: contracts turned in
// since then count.
import { CHRISTMAS_2026 } from "@hype/contracts/flair-catalog";
import { siteItemLegacyId } from "@hype/contracts/site-items";

import { CONTRACT_TURN_IN } from "./mode-modules";
import type { SeasonPack } from "./season-pack";

const HAT = siteItemLegacyId({ id: "hat-santa-2026", source: "flair" });

export const SANTA_HAT_PACK: SeasonPack = {
	category: "Winter Brawl",
	challenges: [
		{
			description:
				"Turn in 5 contracts before the season ends. Player jobs and team contracts do not count.",
			module: CONTRACT_TURN_IN,
			name: "Special Delivery",
			points: 5,
		},
	],
	description:
		"Turn in five contracts before the Smissmas season ends to get Santa Hat 2026.",
	expiresAt: new Date(CHRISTMAS_2026.until),
	keepUnlockAt: true,
	key: "santa-hat-2026",
	name: "Smissmas 2026: Santa Hat",
	plusMonths: 0,
	rewards: HAT === null ? [] : [{ itemLegacyId: HAT, quantity: 1 }],
	unlockAt: new Date(CHRISTMAS_2026.from),
};
