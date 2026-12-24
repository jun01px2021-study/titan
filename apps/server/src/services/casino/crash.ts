// Crash (#155): one shared round per table, played with Lucky Coins. The crash
// point is worked out of the seeds when the round opens (./table-fair.ts), the
// first bet starts the clock, and the end pays every automatic cash-out in one
// transaction. Cash-outs by hand are in crash-cashout.ts, refunds of the weekly
// reset in crash-refund.ts, reads in crash-views.ts.
//
// `startsAt` is the takeoff. `closesAt` lies just after the crash and `result`
// is the crash point: neither leaves the server while the round is open.
import type { PlaceCrashBetInput } from "@hype/contracts/crash";
import {
	CRASH_BETTING_MS,
	CRASH_MAX_PLAYERS,
	CRASH_TOP,
	type CrashTable,
	crashLimitError,
	crashPayout,
	crashPoint,
	crashTimeOf,
} from "@hype/contracts/crash-rules";
import {
	type CasinoRoundStatus,
	CasinoTableRoundModel,
	CasinoTableSeatModel,
	mongoose,
} from "@hype/db";
import { roll } from "@hype/db/lib/fair";
import { withTransaction } from "@hype/db/lib/tx";

import { awardCoins, type GameRef, stakeCoins } from "../coinflip/escrow";
import { assertNotTradeBanned } from "../core/trade-bans";
import { cached, clearCache } from "../stats/cache";
import { nextSequence } from "./common";
import { CasinoError } from "./errors";
import { newFairRecord } from "./table-fair";
import { refundSeats } from "./table-refund";
import { findOrOpen, runDueRounds } from "./table-rounds";
import type { ObjectId, Session } from "./types";

export const CRASH = "crash" as const;

export interface RoundRow {
	_id: ObjectId;
	closesAt?: Date | null;
	coins: number;
	createdAt: Date;
	hash: string;
	number: number;
	outcome?: string | null;
	payout: number;
	publicSeed: string;
	result?: string;
	seatCount: number;
	serverSeed?: string;
	settledAt?: Date | null;
	startsAt?: Date | null;
	status: CasinoRoundStatus;
	table: CrashTable;
}

export interface SeatRow {
	_id: ObjectId;
	auto?: number | null;
	cashout?: number | null;
	coins: number;
	number: number;
	outcome?: string | null;
	payout: number;
	roundId: ObjectId;
	settledAt?: Date | null;
	status: CasinoRoundStatus;
	table: CrashTable;
	userId: ObjectId;
}

export const crashRef = (refId: ObjectId): GameRef => ({
	refId,
	refType: "Crash",
});

/** The crash point of a round, out of its seeds. */
export const crashOfSeeds = (
	serverSeed: string,
	publicSeed: string,
	number: number
): number => crashPoint(roll(serverSeed, publicSeed, number));

/* -------------------------------- the cache ------------------------------- */

const CACHE = "crash:shared:";
/** Every open tab asks for the same table: worked out once in this time. */
const SHARED_MS = 500;

export const sharedTable = <T>(name: string, compute: () => Promise<T>) =>
	cached(`${CACHE}${name}`, SHARED_MS, compute);

/** Call after every write (commit). */
export const invalidateCrash = () => clearCache(CACHE);

/* -------------------------------- the clock ------------------------------- */

/**
 * A round is closed this long after its crash, so a cash-out that came in just
 * before it is written first.
 */
export const CRASH_GRACE_MS = 300;

/** When an open round crashes, once its clock runs. */
export const crashAtOf = (round: Pick<RoundRow, "closesAt">): number =>
	round.closesAt
		? round.closesAt.getTime() - CRASH_GRACE_MS
		: Number.POSITIVE_INFINITY;

/** An automatic cash-out was passed at `at`, before the round crashed. */
export function autoReached(
	round: Pick<RoundRow, "closesAt" | "startsAt">,
	auto: number | null | undefined,
	at: number
): boolean {
	if (!(auto && round.startsAt)) {
		return false;
	}
	const reached = round.startsAt.getTime() + crashTimeOf(auto);
	return reached <= at && reached < crashAtOf(round);
}

/** The start of this server process. */
const BOOTED_AT = new Date(Date.now() - process.uptime() * 1000);
/** The time a player needs to get back in and cash out after a restart. */
const BACK_IN_MS = 5000;

/**
 * The server came back in the middle of this round, or after it, too late for
 * a player to cash out by hand.
 */
const wasCutOff = (round: RoundRow, bootedAt: Date): boolean =>
	Boolean(round.startsAt) &&
	Number(round.startsAt) < bootedAt.getTime() &&
	bootedAt.getTime() > crashAtOf(round) - BACK_IN_MS;

const CUT_OFF =
	"The server restarted while this round was running, so you could not cash out. Your Lucky Coins are back.";

/* -------------------------------- the rounds ------------------------------- */

/** Open the next round of `table`: its crash point is fixed here. */
export async function openRound(
	table: CrashTable,
	session: Session,
	now: Date
): Promise<void> {
	const number = await nextSequence("seq:crash", session);
	const record = newFairRecord(number, (serverSeed, publicSeed) =>
		String(crashOfSeeds(serverSeed, publicSeed, number))
	);
	await CasinoTableRoundModel.create(
		[{ ...record, createdAt: now, game: CRASH, number, table }],
		{ session }
	);
}

/** The open round of a table, made when there is none (one by unique index). */
export const ensureOpenRound = (table: CrashTable): Promise<RoundRow> =>
	findOrOpen(
		async () =>
			await CasinoTableRoundModel.findOne({
				game: CRASH,
				status: "open",
				table,
			}).lean<RoundRow>(),
		(session) => openRound(table, session, new Date()),
		`crash round at ${table}`
	);

/* --------------------------------- betting -------------------------------- */

const CLOSED = "Betting on this round is over. Your coins were not taken.";

function assertLimit(table: CrashTable, coins: number) {
	const problem = crashLimitError(table, coins);
	if (problem) {
		throw new CasinoError(400, "BET_LIMIT", problem);
	}
}

/** The times of a round, set by its first bet. */
function takeoff(round: RoundRow, now: Date) {
	if (round.startsAt && round.closesAt) {
		return { closesAt: round.closesAt, startsAt: round.startsAt };
	}
	const start = now.getTime() + CRASH_BETTING_MS;
	return {
		closesAt: new Date(
			start + crashTimeOf(Number(round.result)) + CRASH_GRACE_MS
		),
		startsAt: new Date(start),
	};
}

/** The coins of the bet are taken and the bet stands, or nothing happens. */
async function bet(
	userId: ObjectId,
	input: PlaceCrashBetInput,
	session: Session
): Promise<void> {
	const { auto, coins, table } = input;
	const now = new Date();
	await assertNotTradeBanned({ userId }, [], now, session);
	const round = await CasinoTableRoundModel.findOne({
		game: CRASH,
		number: input.round,
		status: "open",
		table,
	})
		.select("+result")
		.session(session)
		.lean<RoundRow>();
	if (!round || (round.startsAt && round.startsAt <= now)) {
		throw new CasinoError(409, "CLOSED", CLOSED);
	}
	// The debit writes the player's own row, so two requests of one player run
	// one after the other, and the second one sees the seat of the first.
	await stakeCoins(crashRef(round._id), userId, coins, session);
	const seat = await CasinoTableSeatModel.exists({
		roundId: round._id,
		userId,
	}).session(session);
	if (seat) {
		throw new CasinoError(
			409,
			"ALREADY_IN",
			"You already have a bet in this round."
		);
	}
	if (round.seatCount >= CRASH_MAX_PLAYERS) {
		throw new CasinoError(
			409,
			"TABLE_FULL",
			"This round is full. Bet on the next one."
		);
	}
	await CasinoTableSeatModel.create(
		[
			{
				...(auto === null ? {} : { auto }),
				coins,
				createdAt: now,
				game: CRASH,
				number: round.number,
				roundId: round._id,
				table,
				userId,
			},
		],
		{ session }
	);
	const taken = await CasinoTableRoundModel.updateOne(
		{ _id: round._id, status: "open" },
		{ $inc: { coins, seatCount: 1 }, $set: takeoff(round, now) },
		{ session }
	);
	if (taken.modifiedCount !== 1) {
		throw new CasinoError(409, "CLOSED", CLOSED);
	}
}

/** Bet on the round the player was shown: one bet for a player in a round. */
export async function placeBet(
	userId: string,
	input: PlaceCrashBetInput
): Promise<void> {
	assertLimit(input.table, input.coins);
	const id = new mongoose.Types.ObjectId(userId);
	await withTransaction((session) => bet(id, input, session)).finally(
		invalidateCrash
	);
}

/* --------------------------------- the end -------------------------------- */

export interface SettledRound {
	crash: number;
	number: number;
	payout: number;
	seats: number;
}

/** Where a seat that is still in gets out, or null when it lost. */
function exitOf(seat: SeatRow, crash: number): number | null {
	if (seat.auto && seat.auto <= crash) {
		return seat.auto;
	}
	return crash === CRASH_TOP ? CRASH_TOP : null;
}

/** Every seat of the round, sorted by how it ends. */
function endSeats(rows: readonly SeatRow[], crash: number, cutOff: boolean) {
	const open = rows.filter((row) => row.status === "open");
	const ends = open.map((row) => {
		const cashout = exitOf(row, crash);
		return {
			cashout,
			payout: cashout === null ? 0 : crashPayout(row.coins, cashout),
			row,
		};
	});
	const back = ends.filter(
		({ cashout, row }) => cutOff && cashout === null && !row.auto
	);
	const out = rows.filter((row) => row.status === "settled");
	const played = ends.filter((end) => !back.includes(end));
	return {
		back: back.map(({ row }) => row),
		payout:
			out.reduce((sum, row) => sum + row.payout, 0) +
			played.reduce((sum, end) => sum + end.payout, 0),
		played,
	};
}

async function settle(
	roundId: ObjectId,
	now: Date,
	bootedAt: Date,
	session: Session
): Promise<SettledRound | null> {
	const round = await CasinoTableRoundModel.findOne({
		_id: roundId,
		closesAt: { $lte: now },
		status: "open",
	})
		.select("+result")
		.session(session)
		.lean<RoundRow>();
	if (!round) {
		return null;
	}
	const crash = Number(round.result);
	const rows = await CasinoTableSeatModel.find({ roundId })
		.session(session)
		.lean<SeatRow[]>();
	const { back, payout, played } = endSeats(
		rows,
		crash,
		wasCutOff(round, bootedAt)
	);
	const outcome = String(crash);
	// Before anything is paid: whoever does not close the round pays nothing.
	const closed = await CasinoTableRoundModel.updateOne(
		{ _id: roundId, status: "open" },
		{ $set: { outcome, payout, settledAt: now, status: "settled" } },
		{ session }
	);
	if (closed.modifiedCount !== 1) {
		return null;
	}
	for (const { payout: coins, row } of played) {
		if (coins > 0) {
			// biome-ignore lint/performance/noAwaitInLoops: one session, one write at a time
			await awardCoins(crashRef(roundId), row.userId, coins, session);
		}
	}
	if (played.length > 0) {
		await CasinoTableSeatModel.bulkWrite(
			played.map(({ cashout, payout: coins, row }) => ({
				updateOne: {
					filter: { _id: row._id, status: "open" as const },
					update: {
						$set: {
							...(cashout === null ? {} : { cashout }),
							payout: coins,
							settledAt: now,
							status: "settled" as const,
						},
					},
				},
			})),
			{ session }
		);
	}
	if (back.length > 0) {
		await refundSeats(
			{ game: CRASH, name: "Crash", ref: crashRef },
			round,
			back,
			now,
			CUT_OFF,
			session
		);
	}
	// Also the seats that were cashed out before: their round is over now.
	await CasinoTableSeatModel.updateMany(
		{ roundId, status: "settled" },
		{ $set: { outcome } },
		{ session }
	);
	await openRound(round.table, session, now);
	return { crash, number: round.number, payout, seats: rows.length };
}

/**
 * End a round that crashed: pay the automatic cash-outs once and open the next
 * round. Null when it is not due or somebody else ended it.
 */
export const settleRound = (
	roundId: ObjectId,
	now = new Date(),
	bootedAt = BOOTED_AT
): Promise<SettledRound | null> =>
	withTransaction((session) => settle(roundId, now, bootedAt, session)).finally(
		invalidateCrash
	);

/** The open round of a table, after a crashed one was ended. */
export async function currentRound(table: CrashTable): Promise<RoundRow> {
	const open = await ensureOpenRound(table);
	if (!open.closesAt || open.closesAt > new Date()) {
		return open;
	}
	await settleRound(open._id);
	return ensureOpenRound(table);
}

export interface DueRounds {
	/** Rounds that could not be ended; the next run tries them again. */
	failed: string[];
	settled: number;
}

/** Job body: end every round that crashed. */
export async function settleDueRounds(
	now = new Date(),
	bootedAt = BOOTED_AT
): Promise<DueRounds> {
	const { failed, moved } = await runDueRounds(CRASH, now, (roundId) =>
		settleRound(roundId, now, bootedAt)
	);
	return { failed, settled: moved };
}
