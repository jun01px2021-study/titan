// `GET /api/game/v1/mvm/records/*` (#1913): the MvM records as the in-game menu
// shows them (titan-mvm/records.sp): a short list of missions, the best runs of
// one mission and one run. The site has the same records with more in them
// (@hype/contracts/mission-times). The star times are `GET /mvm/star-times`.
import { z } from "zod";

/** A mission's popfile name as the site knows it, lower case. */
const MissionId = z.string();

/** A saved time and its stars. */
const time = {
	/** The time in milliseconds; 0 when it was saved in whole seconds. */
	ms: z.number().int(),
	seconds: z.number().int(),
	/** 0 when it was saved without them. */
	stars: z.number().int(),
};

/** Who has a time: "Name", or "Name +2" for a team of three. */
const Who = z.string();

/** A run and its team; `id` is the run's own page on the site. */
const run = { ...time, id: z.string(), team: z.number().int() };

export const MvmRecordsListSchema = z.object({
	items: z.array(
		z.object({
			id: MissionId,
			map: z.string(),
			name: z.string(),
			/** Ranked runs of every difficulty. */
			runs: z.number().int(),
			/** The most stars of a ranked run, 0 without one. */
			stars: z.number().int(),
		})
	),
});
export type MvmRecordsList = z.infer<typeof MvmRecordsListSchema>;

export const MvmRecordsBoardSchema = z.object({
	extended: z.boolean(),
	/** The difficulties with ranked runs. */
	groups: z.array(z.object({ extended: z.boolean(), x1000: z.boolean() })),
	/** `map` is empty for a mission nobody knows. */
	mission: z.object({ id: MissionId, map: z.string(), name: z.string() }),
	/** The best ranked run of the asked player, at the same choices. */
	own: z.object(run).nullable(),
	/** The best run of each team, fastest first. */
	runs: z.array(z.object({ ...run, who: Who })),
	/** Team sizes with ranked runs at this difficulty. */
	teams: z.array(z.number().int()),
	/** The best time of each wave that has one. */
	waves: z.array(z.object({ ...time, wave: z.number().int(), who: Who })),
	x1000: z.boolean(),
});
export type MvmRecordsBoard = z.infer<typeof MvmRecordsBoardSchema>;

export const MvmRecordsRunSchema = z.object({
	...run,
	/** Unix seconds of the finish. */
	at: z.number().int(),
	/** Tries of a wave the team lost. */
	lostTries: z.number().int(),
	mission: z.object({ id: MissionId, name: z.string() }),
	/** Names, those at the finish first. */
	players: z.array(z.string()),
	/** The won waves, in order. */
	waves: z.array(z.object({ ...time, wave: z.number().int() })),
});
export type MvmRecordsRun = z.infer<typeof MvmRecordsRunSchema>;
