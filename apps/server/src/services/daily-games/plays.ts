// Starting a play and making its choices. The coin leaves the pocket in the
// transaction that writes the play; the rewards are paid in the transaction
// that writes the last choice. So both happen once, whatever is retried.
import { applyMove, viewPlay } from "@hype/contracts/daily-games/play";
import type {
	GameId,
	GameMoveBody,
	PlayResponse,
	PlayView,
} from "@hype/contracts/daily-games/types";
import {
	dayKey,
	playStatus,
	spendCoin,
} from "@hype/contracts/daily-games/week";
import { DailyGamePlayModel, mongoose } from "@hype/db";
import { isDuplicateKeyError } from "@hype/db/lib/errors";
import { withTransaction } from "@hype/db/lib/tx";

import {
	assertCanPlay,
	type DailyOptions,
	type DailyPlayer,
	ensureAccount,
	lockedAccount,
	type Session,
	saveAccount,
} from "./account";
import { newSeed } from "./deal";
import { DailyGamesError } from "./errors";
import { payRewards } from "./pay";
import {
	findOpenPlay,
	findPlay,
	moveFields,
	type PlayRow,
	recordOf,
	viewOf,
} from "./play-rows";
import { loadRewardPool } from "./pool";
import { dailyGamesState } from "./state";

async function startInside(
	player: DailyPlayer,
	game: GameId,
	{ now, seed }: Required<DailyOptions>,
	session: Session
): Promise<PlayView> {
	const today = dayKey(now.getTime());
	const stored = await lockedAccount(player, session);
	if (await findOpenPlay(player, session)) {
		throw new DailyGamesError("PLAY_OPEN");
	}
	const next = spendCoin(stored.core, game, today);
	if (!next) {
		throw new DailyGamesError(
			playStatus(stored.core, game, today) === "played-today"
				? "PLAYED_TODAY"
				: "NO_DAILY_COIN"
		);
	}
	await saveAccount(stored, next, session);
	const _id = new mongoose.Types.ObjectId();
	await DailyGamePlayModel.create(
		[
			{
				_id,
				day: today,
				game,
				seed,
				startedAt: now,
				steamId: player.steamId,
				userId: new mongoose.Types.ObjectId(player.userId),
			},
		],
		{ session }
	);
	return viewOf({ _id, game, moves: [], open: true, rewards: [], seed });
}

/**
 * Spends one coin on `game` and deals it. Throws PLAY_OPEN while another play
 * is not finished, PLAYED_TODAY, NO_DAILY_COIN or BANNED.
 */
export async function startDailyPlay(
	player: DailyPlayer,
	game: GameId,
	{ now = new Date(), seed = newSeed() }: DailyOptions = {}
): Promise<PlayResponse> {
	await assertCanPlay(player, now);
	await ensureAccount(player);
	try {
		const play = await withTransaction((session) =>
			startInside(player, game, { now, seed }, session)
		);
		return { play, state: await dailyGamesState(player, now) };
	} catch (error) {
		// The unique indexes: one open play, and each game once a day.
		if (isDuplicateKeyError(error)) {
			throw new DailyGamesError("DAILY_GAMES_BUSY", { cause: error });
		}
		throw error;
	}
}

/**
 * Adds the choice to the play only while it is open and has as many choices
 * as were read, so one turn can be written once.
 */
async function writeChoice(
	row: PlayRow,
	body: GameMoveBody,
	over: { finishedAt: Date; outcome: number } | null,
	session: Session
): Promise<void> {
	const written = await DailyGamePlayModel.updateOne(
		{ _id: row._id, moves: { $size: row.moves.length }, open: true },
		{
			$push: { moves: moveFields(body) },
			...(over ? { $set: { ...over, open: false } } : {}),
		},
		{ session }
	);
	if (written.matchedCount !== 1) {
		throw new DailyGamesError("DAILY_GAMES_BUSY");
	}
}

async function moveInside(
	player: DailyPlayer,
	playId: string,
	body: GameMoveBody,
	now: Date,
	session: Session
): Promise<PlayView> {
	const row = await findPlay(player, playId, session);
	if (!row) {
		throw new DailyGamesError("PLAY_NOT_FOUND");
	}
	if (!row.open) {
		throw new DailyGamesError("PLAY_OVER");
	}
	if (body.turn !== row.moves.length) {
		throw new DailyGamesError("DAILY_GAMES_BUSY");
	}
	const record = applyMove(recordOf(row), body);
	if (!record) {
		throw new DailyGamesError("MOVE_NOT_ALLOWED");
	}
	const open = viewOf({ ...row, moves: [...row.moves, moveFields(body)] });
	if (!open.done) {
		await writeChoice(row, body, null, session);
		return open;
	}
	const play = viewPlay(record, await loadRewardPool(session));
	const { outcome, rewards } = play.result ?? { outcome: 0, rewards: [] };
	await writeChoice(row, body, { finishedAt: now, outcome }, session);
	const paid = await payRewards(
		player,
		rewards,
		{
			meta: { game: record.game, outcome },
			reason: "daily-games.play",
			ref: { id: row._id, type: "DailyGamePlay" },
		},
		session
	);
	await DailyGamePlayModel.updateOne(
		{ _id: row._id },
		{ $set: { rewards: paid } },
		{ session }
	);
	return { ...play, result: { outcome, rewards: paid } };
}

/**
 * Makes one choice in a play. The last one ends the play and pays it. Throws
 * PLAY_NOT_FOUND (also for another player's play), PLAY_OVER,
 * MOVE_NOT_ALLOWED, DAILY_GAMES_BUSY (the play moved on) or BANNED.
 */
export async function moveDailyPlay(
	player: DailyPlayer,
	playId: string,
	body: GameMoveBody,
	{ now = new Date() }: Pick<DailyOptions, "now"> = {}
): Promise<PlayResponse> {
	await assertCanPlay(player, now);
	const play = await withTransaction((session) =>
		moveInside(player, playId, body, now, session)
	);
	return { play, state: await dailyGamesState(player, now) };
}
