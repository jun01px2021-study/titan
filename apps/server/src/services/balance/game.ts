// What a game server reads and says about a balance list (#1706).
import { balanceBase, baseWeapon } from "@hype/contracts/balance/base";
import { balanceDiffs, balanceWeapons } from "@hype/contracts/balance/changes";
import type { BalanceListId } from "@hype/contracts/balance/lists";
import { BalanceLoadModel, type mongoose } from "@hype/db";
import type { BalanceListResponse } from "@hype/game-contract";

import { liveVersion, versionChanges } from "./versions";

type Id = mongoose.Types.ObjectId;

const WEAPON_CLASS = /^tf_/u;

/**
 * Whether a weapon plays by the list on top of its own: the game looks for the
 * item, then for its class there before it reads this list.
 */
function isReplaced(
	list: BalanceListId,
	id: string,
	over: BalanceListId
): boolean {
	const top = new Set(balanceBase(over).flatMap((weapon) => weapon.keys));
	const keys = baseWeapon(list, id)?.keys ?? [];
	return (
		keys.every((key) => top.has(key)) ||
		keys.some((key) => WEAPON_CLASS.test(key) && top.has(key))
	);
}

/** Weapons that differ from the version the server reported last. */
async function changedSince(
	serverId: Id,
	list: BalanceListId,
	live: Awaited<ReturnType<typeof liveVersion>>,
	over?: BalanceListId
): Promise<string[]> {
	const load = await BalanceLoadModel.findOne({ list, serverId })
		.select("version")
		.lean<{ version: number }>();
	if (!load || load.version === live.number) {
		return [];
	}
	const had = await versionChanges(list, load.version);
	return had
		? balanceDiffs(list, had, live.changes)
				.filter(({ id }) => !(over && isReplaced(list, id, over)))
				.map(({ name }) => name)
		: [];
}

/** GET /api/game/v1/balance/:list */
export async function gameBalance(
	serverId: Id,
	list: BalanceListId,
	/** The list on top of it on the server's map. */
	over?: BalanceListId
): Promise<BalanceListResponse> {
	const live = await liveVersion(list);
	return {
		changed: await changedSince(serverId, list, live, over),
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
