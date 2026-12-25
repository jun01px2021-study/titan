// A player's Daily Games account: load, create on first use, and the one
// conditional write every change goes through. The rules live in
// @hype/contracts/daily-games/week; nothing here decides anything.
import { GAME_IDS, type GameId } from "@hype/contracts/daily-games/types";
import {
	type CoinAccount,
	NEW_ACCOUNT,
} from "@hype/contracts/daily-games/week";
import { DailyGamesAccountModel, type mongoose } from "@hype/db";
import { isDuplicateKeyError } from "@hype/db/lib/errors";

import { getActiveBan } from "../core/bans";
import { DailyGamesError } from "./errors";

export type ObjectId = mongoose.Types.ObjectId;
export type Session = mongoose.ClientSession;

/** The signed-in player. */
export interface DailyPlayer {
	steamId: string;
	userId: string;
}

/** Tests set the clock and the seed; the server never does. */
export interface DailyOptions {
	now?: Date;
	seed?: string;
}

interface AccountRow {
	_id: ObjectId;
	coins: number;
	daysInRow: number;
	lastClaimDay?: string | null;
	playedDay?: string | null;
	playedGames: string[];
	stamps: string[];
	v: number;
	weeksCompleted: number;
}

export interface StoredAccount {
	core: CoinAccount;
	id: ObjectId;
	v: number;
}

const isGame = (id: string): id is GameId =>
	(GAME_IDS as readonly string[]).includes(id);

/** The part of an account the pure rules read and write. */
const coreOf = (row: AccountRow): CoinAccount => ({
	coins: row.coins,
	daysInRow: row.daysInRow,
	lastClaimDay: row.lastClaimDay ?? null,
	playedDay: row.playedDay ?? null,
	playedGames: row.playedGames.filter(isGame),
	stamps: row.stamps,
	weeksCompleted: row.weeksCompleted,
});

/** The player's account; a new one when they never claimed (writes nothing). */
export async function readAccount(
	player: Pick<DailyPlayer, "userId">
): Promise<CoinAccount> {
	const row = await DailyGamesAccountModel.findOne({
		userId: player.userId,
	}).lean<AccountRow>();
	return row ? coreOf(row) : NEW_ACCOUNT;
}

/** Throws when the player is banned from the site. */
export async function assertCanPlay(
	player: DailyPlayer,
	now: Date
): Promise<void> {
	if (await getActiveBan(player.steamId, now)) {
		throw new DailyGamesError("BANNED");
	}
}

/** Creates the account on first use, so the transaction below can lock it. */
export async function ensureAccount(player: DailyPlayer): Promise<void> {
	try {
		await DailyGamesAccountModel.updateOne(
			{ userId: player.userId },
			{ $setOnInsert: { ...NEW_ACCOUNT, steamId: player.steamId, v: 0 } },
			{ upsert: true }
		);
	} catch (error) {
		// Two first requests at once: the other one made it.
		if (!isDuplicateKeyError(error)) {
			throw error;
		}
	}
}

/** The account inside a transaction (after `ensureAccount`). */
export async function lockedAccount(
	player: DailyPlayer,
	session: Session
): Promise<StoredAccount> {
	const row = await DailyGamesAccountModel.findOne(
		{ userId: player.userId },
		null,
		{ session }
	).lean<AccountRow>();
	if (!row) {
		throw new DailyGamesError("DAILY_GAMES_BUSY");
	}
	return { core: coreOf(row), id: row._id, v: row.v };
}

/**
 * Saves the account as it was read. Two requests at once write the same
 * document, so one of them starts over (WriteConflict) and sees the other's
 * change; `v` refuses anything that still slips past.
 */
export async function saveAccount(
	stored: StoredAccount,
	core: CoinAccount,
	session: Session
): Promise<void> {
	const saved = await DailyGamesAccountModel.updateOne(
		{ _id: stored.id, v: stored.v },
		{ $inc: { v: 1 }, $set: core },
		{ session }
	);
	if (saved.matchedCount !== 1) {
		throw new DailyGamesError("DAILY_GAMES_BUSY");
	}
}
