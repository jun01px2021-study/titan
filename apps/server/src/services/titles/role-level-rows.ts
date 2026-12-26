// The role levels staff set by hand (#1431), as every reader of a level needs
// them. Imports the database and the contracts only, so any service can use it.
import type { LevelRole } from "@hype/contracts/role-levels";
import { type mongoose, RoleLevelModel } from "@hype/db";

type ObjectId = mongoose.Types.ObjectId;

/** Hand-set levels of a role by user id. `only` limits it to some users. */
export async function handSetLevels(
	role: LevelRole,
	only?: ObjectId[]
): Promise<Map<string, number>> {
	const rows = await RoleLevelModel.find(
		{ role, ...(only ? { userId: { $in: only } } : {}) },
		{ level: 1, userId: 1 }
	).lean<{ level: number; userId: ObjectId }[]>();
	return new Map(rows.map((row) => [String(row.userId), row.level]));
}

/** One player's hand-set levels by role, all in one read (#1459). */
export async function handSetLevelsOf(
	userId: ObjectId
): Promise<Map<LevelRole, number>> {
	const rows = await RoleLevelModel.find(
		{ userId },
		{ level: 1, role: 1 }
	).lean<{ level: number; role: LevelRole }[]>();
	return new Map(rows.map((row) => [row.role, row.level]));
}

/**
 * What the caller already has of the player, so that the level reads of one
 * profile do not each ask for it again (#1459).
 */
export interface LoadedPlayer {
	byHand: Promise<Map<LevelRole, number>>;
	steamId: string;
}

/** One player's hand-set level of a role, 0 for none. */
export async function handSetLevelOf(
	role: LevelRole,
	userId: ObjectId
): Promise<number> {
	const levels = await handSetLevels(role, [userId]);
	return levels.get(String(userId)) ?? 0;
}
