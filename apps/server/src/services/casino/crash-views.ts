// What the crash pages show (#155): the table, past rounds, a player's own bets
// and the fairness check. An open round shows its takeoff and nothing about its
// end: not the crash point, not the seed and not `closesAt`.
import type {
	CrashPastRound,
	CrashRound,
	CrashSeat,
	CrashVerification,
	CrashView,
} from "@hype/contracts/crash";
import {
	CRASH_TABLES,
	type CrashTable,
	crashPayout,
} from "@hype/contracts/crash-rules";
import type { CursorPage } from "@hype/contracts/pagination";
import {
	CasinoTableRoundModel,
	CasinoTableSeatModel,
	mongoose,
} from "@hype/db";

import {
	NUMBER_DESC,
	numberCursorFilter,
	numberCursorPage,
	userSummaries,
} from "./common";
import {
	autoReached,
	CRASH,
	crashOfSeeds,
	currentRound,
	type RoundRow,
	type SeatRow,
	sharedTable,
} from "./crash";
import { tableHash } from "./table-fair";
import type { ObjectId } from "./types";

/** Crash points in the row of last results. */
const LAST_SHOWN = 12;
/** Players listed at the table; the count is in `tables`. */
const PLAYERS_SHOWN = 30;

const iso = (date: Date | null | undefined) => date?.toISOString() ?? null;

/** The times of an open round, to tell which automatic cash-outs it passed. */
type Clock = Pick<RoundRow, "closesAt" | "startsAt">;

/** Where a seat got out. An automatic one shows before the end pays it. */
const exitOf = (seat: SeatRow, clock: Clock | null): number | null => {
	if (seat.cashout) {
		return seat.cashout;
	}
	const open = seat.status === "open" && clock;
	return open && autoReached(open, seat.auto, Date.now())
		? (seat.auto ?? null)
		: null;
};

async function roundView(row: RoundRow): Promise<CrashRound> {
	const seats = await CasinoTableSeatModel.find({ roundId: row._id })
		.sort({ coins: -1, _id: 1 })
		.limit(PLAYERS_SHOWN)
		.lean<SeatRow[]>();
	const users = await userSummaries(seats.map((seat) => seat.userId));
	return {
		coins: row.coins,
		hash: row.hash,
		number: row.number,
		players: seats.flatMap((seat) => {
			const user = users.get(String(seat.userId));
			return user
				? [{ cashout: exitOf(seat, row), coins: seat.coins, user }]
				: [];
		}),
		publicSeed: row.publicSeed,
		startsAt: iso(row.startsAt),
	};
}

function seatView(seat: SeatRow, clock: Clock | null): CrashSeat {
	const cashout = exitOf(seat, clock);
	return {
		auto: seat.auto ?? null,
		cashout,
		coins: seat.coins,
		crash:
			seat.status === "settled" && seat.outcome ? Number(seat.outcome) : null,
		id: String(seat._id),
		number: seat.number,
		payout: cashout === null ? seat.payout : crashPayout(seat.coins, cashout),
		settledAt: iso(seat.settledAt),
		status: seat.status,
		table: seat.table,
	};
}

/** The part of a table that is the same for everybody. */
const sharedView = (table: CrashTable) =>
	sharedTable(table, async () => {
		const open = await currentRound(table);
		const [round, past, rounds] = await Promise.all([
			roundView(open),
			CasinoTableRoundModel.find({ game: CRASH, status: "settled", table })
				.sort(NUMBER_DESC)
				.limit(LAST_SHOWN)
				.lean<RoundRow[]>(),
			CasinoTableRoundModel.find({ game: CRASH, status: "open" })
				.select("seatCount table")
				.lean<Pick<RoundRow, "seatCount" | "table">[]>(),
		]);
		return {
			clock: { closesAt: open.closesAt, startsAt: open.startsAt },
			last: past.map((row) => ({
				crash: Number(row.outcome),
				number: row.number,
			})),
			lastId: past[0]?._id,
			openId: open._id,
			round,
			table,
			tables: CRASH_TABLES.map((key) => ({
				players: rounds.find((row) => row.table === key)?.seatCount ?? 0,
				table: key,
			})),
		};
	});

async function viewerSeats(
	viewerId: string | null,
	roundIds: readonly ObjectId[]
): Promise<SeatRow[]> {
	if (!viewerId) {
		return [];
	}
	return await CasinoTableSeatModel.find({
		roundId: { $in: roundIds },
		userId: new mongoose.Types.ObjectId(viewerId),
	}).lean<SeatRow[]>();
}

/** A table as the page shows it, with the viewer's own bet. */
export async function getTable(
	table: CrashTable,
	viewerId: string | null
): Promise<CrashView> {
	// `clock` and the ids stay here: `clock` says when the round crashes.
	const { clock, lastId, openId, ...shared } = await sharedView(table);
	const seats = await viewerSeats(
		viewerId,
		lastId ? [openId, lastId] : [openId]
	);
	const seatIn = (id: ObjectId | undefined) => {
		const seat = seats.find((row) => id?.equals(row.roundId));
		return seat ? seatView(seat, id === openId ? clock : null) : null;
	};
	return {
		...shared,
		mine: seatIn(openId),
		mineLast: seatIn(lastId),
		now: new Date().toISOString(),
	};
}

/** Rounds of a table that crashed, newest first. */
export async function getHistory(
	table: CrashTable,
	cursor: string | undefined,
	limit: number
): Promise<CursorPage<CrashPastRound>> {
	const rows = await CasinoTableRoundModel.find({
		game: CRASH,
		status: "settled",
		table,
		...numberCursorFilter(cursor),
	})
		.sort(NUMBER_DESC)
		.limit(limit + 1)
		.lean<RoundRow[]>();
	return numberCursorPage(rows, limit, (page) =>
		page.map((row) => ({
			coins: row.coins,
			crash: Number(row.outcome),
			hash: row.hash,
			number: row.number,
			payout: row.payout,
			players: row.seatCount,
			settledAt: (row.settledAt ?? row.createdAt).toISOString(),
			table: row.table,
		}))
	);
}

/** The rounds a player bet on, at every table, newest first. */
export async function getOwnRounds(
	userId: string,
	cursor: string | undefined,
	limit: number
): Promise<CursorPage<CrashSeat>> {
	const rows = await CasinoTableSeatModel.find({
		game: CRASH,
		userId: new mongoose.Types.ObjectId(userId),
		...numberCursorFilter(cursor),
	})
		.sort(NUMBER_DESC)
		.limit(limit + 1)
		.lean<SeatRow[]>();
	return numberCursorPage(rows, limit, (page) =>
		page.map((row) => seatView(row, null))
	);
}

/** The seeds of a round that crashed, its crash point and hash worked out again. */
export async function verifyRound(
	hash: string
): Promise<CrashVerification | null> {
	const row = await CasinoTableRoundModel.findOne({
		game: CRASH,
		hash,
		status: "settled",
	})
		.select("+serverSeed +result")
		.lean<RoundRow>();
	if (!(row?.serverSeed && row.result)) {
		return null;
	}
	const computedCrash = crashOfSeeds(
		row.serverSeed,
		row.publicSeed,
		row.number
	);
	const computedHash = tableHash(
		row.serverSeed,
		row.publicSeed,
		row.number,
		String(computedCrash)
	);
	return {
		computedCrash,
		computedHash,
		crash: Number(row.result),
		hash: row.hash,
		matches: computedHash === row.hash && computedCrash === Number(row.result),
		number: row.number,
		publicSeed: row.publicSeed,
		serverSeed: row.serverSeed,
		settledAt: (row.settledAt ?? row.createdAt).toISOString(),
		table: row.table,
	};
}
