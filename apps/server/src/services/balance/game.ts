// What a game server reads and says about a balance list (#1706).
import { balanceBans } from "@hype/contracts/balance/bans";
import { balanceBase, baseWeapon } from "@hype/contracts/balance/base";
import { balanceDiffs, balanceWeapons } from "@hype/contracts/balance/changes";
import {
	BAN,
	type BalanceChange,
	type BalanceListId,
	isBanList,
	isTextList,
	lineText,
} from "@hype/contracts/balance/lists";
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

/** A plugin reads a ban's reason into 192 bytes. */
const REASON_BYTES = 191;
const UNSAFE = /["\s]+/gu;

/** One line without quotes, cut between two characters where it is too long. */
function gameText(text: string): string {
	let line = "";
	let bytes = 0;
	for (const letter of text.replaceAll(UNSAFE, " ").trim()) {
		bytes += Buffer.byteLength(letter);
		if (bytes > REASON_BYTES) {
			break;
		}
		line += letter;
	}
	return line.trim();
}

/** The banned weapons only: also of version 0, for there is no file of them. */
const gameBans = (list: BalanceListId, changes: readonly BalanceChange[]) =>
	balanceBans(list, changes).map(({ keys, name, reason }) => ({
		attributes: [BAN],
		keys,
		name,
		reason: gameText(reason),
	}));

const BREAKS = /\n/gu;

/**
 * The changed subtitles only: the map's own file has the others. A line break
 * is the two characters the game's subtitle files have for it.
 */
const gameLines = (list: BalanceListId, changes: readonly BalanceChange[]) =>
	changes.flatMap(({ attributes, id }) => {
		const line = baseWeapon(list, id);
		const text = lineText(attributes).replaceAll(BREAKS, "\\n");
		return line ? [{ attributes: [], keys: line.keys, text }] : [];
	});

function gameWeapons(
	list: BalanceListId,
	{ changes, number }: Awaited<ReturnType<typeof liveVersion>>
): BalanceListResponse["weapons"] {
	if (isBanList(list)) {
		return gameBans(list, changes);
	}
	if (isTextList(list)) {
		return gameLines(list, changes);
	}
	return number === 0
		? []
		: balanceWeapons(list, changes).map(({ attributes, keys }) => ({
				attributes,
				keys,
			}));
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
		weapons: gameWeapons(list, live),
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
