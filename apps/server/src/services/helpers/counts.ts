// How many different newcomers thanked a player, and the Helper level that
// gives (#178). A banned newcomer does not count, so banning second accounts
// takes back what they gave. Imports the database and the contracts only, so
// the role levels (../titles/role-levels.ts) can use it.
import { countedRoleLevel } from "@hype/contracts/role-levels";
import { HelperThanksModel, type mongoose, UserModel } from "@hype/db";

type ObjectId = mongoose.Types.ObjectId;

export interface HelperCount {
	count: number;
	/** The newest thanks that counts. */
	last: Date;
}

/** What each of `helperIds` was thanked for, by user id. None: not in the map. */
export async function helperCounts(
	helperIds: readonly ObjectId[]
): Promise<Map<string, HelperCount>> {
	if (helperIds.length === 0) {
		return new Map();
	}
	const rows = await HelperThanksModel.aggregate<
		HelperCount & { _id: ObjectId }
	>([
		{ $match: { helperId: { $in: [...helperIds] } } },
		{
			$lookup: {
				as: "banned",
				foreignField: "_id",
				from: UserModel.collection.collectionName,
				localField: "newcomerId",
				pipeline: [{ $match: { banned: true } }, { $project: { _id: 1 } }],
			},
		},
		{ $match: { banned: { $size: 0 } } },
		{
			$group: {
				_id: "$helperId",
				count: { $sum: 1 },
				last: { $max: "$createdAt" },
			},
		},
	]);
	return new Map(
		rows.map(({ _id, count, last }) => [String(_id), { count, last }])
	);
}

/** One player's count, 0 for none. */
export async function helperCountOf(helperId: ObjectId): Promise<number> {
	const counts = await helperCounts([helperId]);
	return counts.get(String(helperId))?.count ?? 0;
}

/** The Helper level one player's count reaches, 0 for none. */
export const countedHelperLevel = async (helperId: ObjectId): Promise<number> =>
	countedRoleLevel("helper", await helperCountOf(helperId));
