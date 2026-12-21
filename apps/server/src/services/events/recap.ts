// The people on an event page (#1059): who answered Going, and after the
// event the players who finished its linked challenge pack.
import type { EventRecap } from "@hype/contracts/events";
import {
	ChallengeModel,
	ChallengeSetModel,
	EventRegistrationModel,
	UserChallengeModel,
} from "@hype/db";

import { setFinishTarget } from "../challenges/leaderboards";
import { type PublicProfile, profilesFor } from "./access";
import type { ObjectIdT } from "./types";

/** Faces in the event page's "Going" stack. */
export const GOING_SHOWN = 12;
/** Faces in the recap's "Finished the pack" row. */
export const FINISHERS_SHOWN = 12;

const inOrder = (ids: ObjectIdT[], profiles: Map<string, PublicProfile>) =>
	ids
		.map((id) => profiles.get(String(id)))
		.filter((p): p is PublicProfile => !!p);

/** The newest Going answers of one event (its own date, not the series). */
export async function goingProfiles(
	eventId: ObjectIdT
): Promise<PublicProfile[]> {
	const rows = await EventRegistrationModel.find(
		{ eventId, response: "yes" },
		{ userId: 1 }
	)
		.sort({ respondedAt: -1, _id: -1 })
		.limit(GOING_SHOWN)
		.lean<{ userId: ObjectIdT }[]>();
	const ids = rows.map((r) => r.userId);
	return inOrder(ids, await profilesFor(ids));
}

/**
 * Players who finished the pack (as many completed challenges as its reward
 * asks for, the same target as the pack's leaderboard), first to finish
 * first, and how many finished in all.
 */
export async function packRecap(setId: ObjectIdT): Promise<EventRecap> {
	const [set, total] = await Promise.all([
		ChallengeSetModel.findById(setId, { rewardRequirement: 1 }).lean<{
			rewardRequirement?: number | null;
		}>(),
		ChallengeModel.countDocuments({ setId }),
	]);
	if (!set || total === 0) {
		return { finished: 0, finishers: [] };
	}
	const target = setFinishTarget(set.rewardRequirement ?? 0, total);
	const [result] = await UserChallengeModel.aggregate<{
		count: { n: number }[];
		rows: { _id: ObjectIdT }[];
	}>([
		{ $match: { setId, status: "completed" } },
		{
			$group: {
				_id: "$userId",
				done: { $sum: 1 },
				finishedAt: { $max: "$completedAt" },
			},
		},
		{ $match: { done: { $gte: target } } },
		{
			$facet: {
				count: [{ $count: "n" }],
				rows: [
					{ $sort: { finishedAt: 1, _id: 1 } },
					{ $limit: FINISHERS_SHOWN },
				],
			},
		},
	]);
	const ids = (result?.rows ?? []).map((r) => r._id);
	return {
		finished: result?.count[0]?.n ?? 0,
		finishers: inOrder(ids, await profilesFor(ids)),
	};
}
