// What a game server reads and says about a balance list (#1706).
import { balanceDiffs, balanceWeapons } from "@hype/contracts/balance/changes";
import type { BalanceListId } from "@hype/contracts/balance/lists";
import { BalanceLoadModel, type mongoose } from "@hype/db";
import type { BalanceListResponse } from "@hype/game-contract";

import { liveVersion, versionChanges } from "./versions";

type Id = mongoose.Types.ObjectId;

/** Weapons that differ from the version the server reported last. */
async function changedSince(
	serverId: Id,
	list: BalanceListId,
	live: Awaited<ReturnType<typeof liveVersion>>
): Promise<string[]> {
	const load = await BalanceLoadModel.findOne({ list, serverId })
		.select("version")
		.lean<{ version: number }>();
	if (!load || load.version === live.number) {
		return [];
	}
	const had = await versionChanges(list, load.version);
	return had
		? balanceDiffs(list, had, live.changes).map(({ name }) => name)
		: [];
}

/** GET /api/game/v1/balance/:list */
export async function gameBalance(
	serverId: Id,
	list: BalanceListId
): Promise<BalanceListResponse> {
	const live = await liveVersion(list);
	return {
		changed: await changedSince(serverId, list, live),
		list,
		version: live.number,
		weapons:
			live.number === 0
				? []
				: balanceWeapons(list, live.changes).map(({ attributes, keys }) => ({
						attributes,
						keys,
					})),
	};
}

/** POST /api/game/v1/balance/:list/loaded */
export async function recordBalanceLoad(
	serverId: Id,
	list: BalanceListId,
	version: number,
	now = new Date()
): Promise<void> {
	await BalanceLoadModel.updateOne(
		{ list, serverId },
		{ $set: { loadedAt: now, version } },
		{ upsert: true }
	);
}
