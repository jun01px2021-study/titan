// The players that changed rows name, shared by the job stream routes that
// look at a player when a row of theirs changes: the medals
// (./medal-routes.ts) and the achievement coins (./achievement-routes.ts).
import { mongoose, ProfileModel } from "@hype/db";

import type { ChangeEvent } from "../../lib/change-stream";
import type { StreamRoute } from "./watcher";

export interface PlayerSource extends Pick<StreamRoute, "fields" | "match"> {
	model: { collection: { collectionName: string } };
	/** Inserts only when absent. */
	operations?: StreamRoute["operations"];
	/** The row's fields that name the player by Steam id… */
	steamIds?: readonly string[];
	/** …or by user id. `userId` when neither is given. */
	userIds?: readonly string[];
	/** Rows that count, read as they are now. */
	where?: Record<string, unknown>;
}

export const CHANGED = ["insert", "update"] as const;

/** The user ids of the players the changed rows name, once each. */
export async function playersOf(
	source: PlayerSource,
	changes: readonly ChangeEvent[]
): Promise<Set<string>> {
	const ids = changes.map((change) => change.documentKey?._id);
	const steam = source.steamIds ?? [];
	const users = source.userIds ?? (source.steamIds ? [] : ["userId"]);
	const rows = await mongoose.connection
		.collection(source.model.collection.collectionName)
		.find(
			{ $and: [{ _id: { $in: ids as never[] } }, source.where ?? {}] },
			{
				projection: Object.fromEntries([...steam, ...users].map((f) => [f, 1])),
			}
		)
		.toArray();
	const values = (fields: readonly string[]): string[] =>
		rows.flatMap((row) =>
			fields.flatMap((field) => (row[field] ? [String(row[field])] : []))
		);
	const players = new Set(values(users));
	const steamIds = [...new Set(values(steam))];
	if (steamIds.length > 0) {
		const profiles = await ProfileModel.find(
			{ steamId: { $in: steamIds } },
			{ userId: 1 }
		).lean<{ userId?: mongoose.Types.ObjectId | null }[]>();
		for (const { userId } of profiles) {
			if (userId) {
				players.add(String(userId));
			}
		}
	}
	return players;
}
