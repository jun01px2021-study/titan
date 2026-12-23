// One-time data step (titantf/titan#1732): the goal contracts of Slender
// Fortress. The players in the round can only do three things together: collect
// pages, get out and survive, so the pool gets one entry for each. The plugin
// draws nothing else there (titan-missions, Run_FitsMap). A marker in
// `data_migrations` makes a re-run a no-op, so what staff change or delete
// stays that way.
import { GameMissionDefModel, mongoose } from "@hype/db";

import { SLENDER_TAG } from "./mission-goals";

export const SLENDER_GOALS_ID = "slender-goals-1732";

/** Points are for 12 players in the round; 6 or fewer need half (`MISSION_SCALE`). */
export const SLENDER_GOALS = [
	{
		code: "sf_finditem",
		key: "slender-pages",
		name: "Collect pages",
		points: 20,
		score: 3,
	},
	{
		code: "sf_escape",
		key: "slender-escape",
		name: "Escape the map",
		points: 6,
		score: 10,
	},
	{
		code: "win_round",
		key: "slender-survive",
		name: "Survive rounds",
		points: 6,
		score: 10,
	},
] as const;

interface Marker {
	_id: string;
	at: Date;
	changed: number;
}

const markers = () => mongoose.connection.collection<Marker>("data_migrations");

/**
 * Adds the entries once. How many were added, or null when the step ran
 * before. Safe on two replicas at once: every write only inserts.
 */
export async function seedSlenderGoalsOnce(): Promise<{
	changed: number;
} | null> {
	if (await markers().findOne({ _id: SLENDER_GOALS_ID })) {
		return null;
	}
	const results = await Promise.all(
		SLENDER_GOALS.map(({ key, ...rest }) =>
			GameMissionDefModel.updateOne(
				{ key },
				{ $setOnInsert: { ...rest, enabled: true, gamemode: SLENDER_TAG } },
				{ upsert: true }
			)
		)
	);
	const changed = results.reduce((sum, r) => sum + r.upsertedCount, 0);
	await markers().updateOne(
		{ _id: SLENDER_GOALS_ID },
		{ $setOnInsert: { at: new Date(), changed } },
		{ upsert: true }
	);
	return { changed };
}
