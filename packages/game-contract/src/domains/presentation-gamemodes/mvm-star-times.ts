// `POST /api/game/v1/mvm/star-times` (#1483): the star times of a mission and
// of each of its waves, and the best times so far. titan-mvm asks when a
// mission loads and when the team size, a modifier or a setting changes, and
// sends what the loaded mission file has.
import { z } from "zod";

import { SteamId64 } from "../../common";
import { MvmMapName, MvmPopfile, MvmStarTimesSchema } from "./mvm";
import { MvmLoad, MvmMods } from "./mvm-estimate";

export const MvmStarTimesBody = z.object({
	/** The extended upgrade list is on (#1640): best times of such runs only, no clears. */
	extendedUpgrades: z.boolean().default(false),
	/** Left out when the mission file can't be read: then only clears count. */
	load: MvmLoad.optional(),
	map: MvmMapName,
	mods: MvmMods.default([]),
	/** The defenders whose own best wave times are wanted. */
	players: z.array(SteamId64).max(100).default([]),
	popfile: MvmPopfile.default(""),
	/** Players on the defending team. */
	teamSize: z.number().int().min(1).max(100),
	x1000: z.boolean().default(false),
});
export type MvmStarTimesBody = z.infer<typeof MvmStarTimesBody>;

/** Best ranked seconds of each wave from wave 1 on, 0 without one. */
const BestWaves = z.array(z.number().int());

/** Who has the server's best time: "Name", or "Name +2" for a team of three. */
const Holder = z.string();

export const MvmStarTimesResponseSchema = z.object({
	best: BestWaves,
	/** Recorded ranked clears of this mission, team size and x1000 setting. */
	clears: z.number().int(),
	/** Who has the best time of each wave, "" without one. */
	holders: z.array(Holder),
	/** The best ranked time of the whole mission, 0 without one. */
	mission: z.object({ best: z.number().int(), holder: Holder }),
	/** The asked players who have a ranked time; `mission` is 0 without one of the mission. */
	players: z.array(
		z.object({
			best: BestWaves,
			mission: z.number().int(),
			steamId: SteamId64,
		})
	),
	times: MvmStarTimesSchema,
	/** The star times of each wave; empty while they are not known. */
	waves: z.array(MvmStarTimesSchema),
});
export type MvmStarTimesResponse = z.infer<typeof MvmStarTimesResponseSchema>;
