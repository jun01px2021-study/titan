// One-time data step (titantf/titan#1419): the in-game side panel gets an Auto
// mode that is on by default. Players who had already chosen what they track
// stay on Manual, so their panel looks as they left it:
// - a tracked list that is not what the server builds by itself (a tracked
//   quest or challenge, the Team Contract untracked, or new contracts not
//   tracked). A list with only contracts and the Team Contract is no choice:
//   taking a contract writes it;
// - a quest or challenge pinned before the tracked list existed (#748).
// A choice of Auto or Manual made before this step ran is left alone. A
// marker in `data_migrations` makes a re-run a single read; the
// `side-panel-keep-chosen` job runs it at each deploy (jobs/pkg-challenges.ts).
import {
	mongoose,
	PlayerQuestModel,
	PlayerTrackingModel,
	ProfileModel,
	UserChallengeModel,
} from "@hype/db";
import { isDuplicateKeyError } from "@hype/db/lib/errors";

export const SIDE_PANEL_MIGRATION_ID = "side-panel-manual-1419";

/** `gameSettings.sidePanel`: the player's tracked list, as before Auto. */
const MANUAL = 0;
/** `PlayerQuest.status` is a number: 0 = active. */
const QUEST_ACTIVE = 0;

interface Marker {
	_id: string;
	at: Date;
	changed: number;
}

export interface KeepChosenResult {
	/** Players put on Manual. */
	changed: number;
	/** Players with a list or pins of their own. */
	chosen: number;
}

const markers = () => mongoose.connection.collection<Marker>("data_migrations");

/** The players who chose what their side panel shows. */
async function choosers(): Promise<mongoose.Types.ObjectId[]> {
	const lists = await Promise.all([
		PlayerTrackingModel.distinct("userId", {
			$or: [
				{ autoTrack: false },
				{ "items.kind": { $in: ["challenge", "quest"] } },
				{ "items.kind": { $ne: "team" } },
			],
		}),
		PlayerQuestModel.distinct("userId", {
			pinned: true,
			status: QUEST_ACTIVE,
		}),
		UserChallengeModel.distinct("userId", { pinned: true, status: "active" }),
	]);
	const ids = new Set(lists.flat().map((id) => (id ? String(id) : "")));
	ids.delete("");
	return [...ids].map((id) => new mongoose.Types.ObjectId(id));
}

/** Null when the marker says it already ran. */
export async function keepChosenPanelsOnce(
	now: Date
): Promise<KeepChosenResult | null> {
	if (await markers().findOne({ _id: SIDE_PANEL_MIGRATION_ID })) {
		return null;
	}
	const ids = await choosers();
	const { modifiedCount: changed } = await ProfileModel.updateMany(
		// null: nobody chose Auto or Manual yet (the key has no database default).
		{ "gameSettings.sidePanel": null, userId: { $in: ids } },
		{
			$set: {
				"gameSettings.sidePanel": MANUAL,
				"gameSettingsUpdatedAt.sidePanel": now,
			},
		}
	);
	await markers()
		.insertOne({ _id: SIDE_PANEL_MIGRATION_ID, at: now, changed })
		.catch((error: unknown) => {
			// Another run finished first: same result.
			if (!isDuplicateKeyError(error)) {
				throw error;
			}
		});
	return { changed, chosen: ids.length };
}
