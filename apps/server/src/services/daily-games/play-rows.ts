// Plays as they are stored, and what a player may see of them. The seed is
// read only by the two functions that replay a play, and `viewOf` is the only
// way a play leaves the server.
import { type PlayRecord, viewPlay } from "@hype/contracts/daily-games/play";
import type { RewardPool } from "@hype/contracts/daily-games/rewards";
import {
	GAME_IDS,
	type GameId,
	type GameMove,
	type PlayResult,
	type PlayView,
	type Reward,
} from "@hype/contracts/daily-games/types";
import { DailyGamePlayModel } from "@hype/db";

import type { DailyPlayer, ObjectId, Session } from "./account";
import { streamsFrom } from "./deal";

interface MoveRow {
	crate?: number | null;
	guess?: string | null;
	locker?: number | null;
}

interface RewardRow {
	amount?: number | null;
	item?: {
		copyId?: string | null;
		id: string;
		image?: string | null;
		name: string;
		quality?: string | null;
		type?: string | null;
	} | null;
	kind: string;
}

interface ResultRow {
	game: string;
	outcome?: number | null;
	rewards: RewardRow[];
}

/** A play with its seed: server only. */
export interface PlayRow extends ResultRow {
	_id: ObjectId;
	moves: MoveRow[];
	open: boolean;
	seed: string;
}

/** Nothing is rolled from it: the view of an open play pays nothing. */
const NO_POOL: RewardPool = { cosmetics: [], expPack: null };

/** The play the rules work on, dealt again from its seed. */
export function recordOf(row: PlayRow): PlayRecord {
	const base = { id: String(row._id), streams: streamsFrom(row.seed) };
	if (row.game === "supply-drop") {
		const moves = row.moves.map(({ crate }) => ({ crate: crate ?? 0 }));
		return { ...base, game: "supply-drop", moves };
	}
	if (row.game === "payload-push") {
		const moves = row.moves.map(({ guess }) => ({
			guess: guess === "lower" ? ("lower" as const) : ("higher" as const),
		}));
		return { ...base, game: "payload-push", moves };
	}
	const moves = row.moves.map(({ locker }) => ({ locker: locker ?? 0 }));
	return { ...base, game: "locker-match", moves };
}

function rewardOf({ amount, item, kind }: RewardRow): Reward {
	if (item) {
		return {
			item: {
				...(item.copyId ? { copyId: item.copyId } : {}),
				id: item.id,
				image: item.image ?? "",
				name: item.name,
				quality: item.quality ?? "",
				type: item.type ?? "",
			},
			kind: "item",
		};
	}
	return { amount: amount ?? 0, kind: kind === "gems" ? "gems" : "xp" };
}

const resultOf = (row: ResultRow): PlayResult => ({
	outcome: row.outcome ?? 0,
	rewards: row.rewards.map(rewardOf),
});

/** An open play as the player may see it: nothing hidden, no rewards. */
export const viewOf = (row: PlayRow): PlayView =>
	viewPlay(recordOf(row), NO_POOL);

/** The player's play that is not finished, from today or an earlier day. */
export const findOpenPlay = (player: DailyPlayer, session?: Session) =>
	DailyGamePlayModel.findOne({ open: true, userId: player.userId }, "+seed", {
		session,
	}).lean<PlayRow>();

/** One play of the player, open or over. */
export const findPlay = (
	player: DailyPlayer,
	playId: string,
	session: Session
) =>
	DailyGamePlayModel.findOne({ _id: playId, userId: player.userId }, "+seed", {
		session,
	}).lean<PlayRow>();

/** What each game paid on `day`; a game without a finished play has no entry. */
export async function resultsOn(
	player: DailyPlayer,
	day: string
): Promise<Partial<Record<GameId, PlayResult>>> {
	const rows = await DailyGamePlayModel.find(
		{ day, open: false, userId: player.userId },
		{ game: 1, outcome: 1, rewards: 1 }
	).lean<ResultRow[]>();
	const results: Partial<Record<GameId, PlayResult>> = {};
	for (const game of GAME_IDS) {
		const row = rows.find((r) => r.game === game);
		if (row) {
			results[game] = resultOf(row);
		}
	}
	return results;
}

/** The fields of a choice that are stored: never the turn it was sent for. */
export function moveFields(move: GameMove): MoveRow {
	if ("crate" in move) {
		return { crate: move.crate };
	}
	return "guess" in move ? { guess: move.guess } : { locker: move.locker };
}
