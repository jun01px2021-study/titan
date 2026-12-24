// What the roulette pages show (#848): the table, past rounds, a player's own
// bets and the fairness check. The pocket and the seed of an open round are
// never read here.
import type { CursorPage } from "@hype/contracts/pagination";
import type {
	RoulettePastRound,
	RouletteRound,
	RouletteSeat,
	RouletteVerification,
	RouletteView,
} from "@hype/contracts/roulette";
import {
	ROULETTE_TABLES,
	type RouletteTable,
} from "@hype/contracts/roulette-rules";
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
	currentRound,
	ROULETTE,
	type RoundRow,
	type SeatRow,
	sharedTable,
} from "./roulette";
import { tableHash } from "./table-fair";
import type { ObjectId } from "./types";

/** Pockets in the row of last results. */
const LAST_SHOWN = 12;
/** Players listed at the table; the count is in `tables`. */
const PLAYERS_SHOWN = 30;

const iso = (date: Date | null | undefined) => date?.toISOString() ?? null;

async function roundView(row: RoundRow): Promise<RouletteRound> {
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
			return user ? [{ coins: seat.coins, user }] : [];
		}),
		publicSeed: row.publicSeed,
		spinAt: iso(row.closesAt),
	};
}

const seatView = (seat: SeatRow): RouletteSeat => ({
	bets: seat.bets.map(({ coins, payout, spot }) => ({ coins, payout, spot })),
	coins: seat.coins,
	id: String(seat._id),
	number: seat.number,
	payout: seat.payout,
	pocket: seat.status === "settled" ? Number(seat.outcome) : null,
	settledAt: iso(seat.settledAt),
	status: seat.status,
	table: seat.table,
});

/** The part of a table that is the same for everybody. */
const sharedView = (table: RouletteTable) =>
	sharedTable(table, async () => {
		const open = await currentRound(table);
		const [round, past, rounds] = await Promise.all([
			roundView(open),
			CasinoTableRoundModel.find({ game: ROULETTE, status: "settled", table })
				.sort(NUMBER_DESC)
				.limit(LAST_SHOWN)
				.lean<RoundRow[]>(),
			CasinoTableRoundModel.find({ game: ROULETTE, status: "open" })
				.select("seatCount table")
				.lean<Pick<RoundRow, "seatCount" | "table">[]>(),
		]);
		return {
			last: past.map((row) => ({
				number: row.number,
				pocket: Number(row.outcome),
			})),
			lastId: past[0]?._id,
			openId: open._id,
			round,
			table,
			tables: ROULETTE_TABLES.map((key) => ({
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

/** A table as the page shows it, with the viewer's own bets. */
export async function getTable(
	table: RouletteTable,
	viewerId: string | null
): Promise<RouletteView> {
	const { lastId, openId, ...shared } = await sharedView(table);
	const seats = await viewerSeats(
		viewerId,
		lastId ? [openId, lastId] : [openId]
	);
	const seatIn = (id: ObjectId | undefined) => {
		const seat = seats.find((row) => id?.equals(row.roundId));
		return seat ? seatView(seat) : null;
	};
	return {
		...shared,
		mine: seatIn(openId),
		mineLast: seatIn(lastId),
		now: new Date().toISOString(),
	};
}

/** Rounds of a table that were spun, newest first. */
export async function getHistory(
	table: RouletteTable,
	cursor: string | undefined,
	limit: number
): Promise<CursorPage<RoulettePastRound>> {
	const rows = await CasinoTableRoundModel.find({
		game: ROULETTE,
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
			hash: row.hash,
			number: row.number,
			payout: row.payout,
			players: row.seatCount,
			pocket: Number(row.outcome),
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
): Promise<CursorPage<RouletteSeat>> {
	const rows = await CasinoTableSeatModel.find({
		game: ROULETTE,
		userId: new mongoose.Types.ObjectId(userId),
		...numberCursorFilter(cursor),
	})
		.sort(NUMBER_DESC)
		.limit(limit + 1)
		.lean<SeatRow[]>();
	return numberCursorPage(rows, limit, (page) => page.map(seatView));
}

/** The seeds of a round that was spun, and its hash worked out again. */
export async function verifyRound(
	hash: string
): Promise<RouletteVerification | null> {
	const row = await CasinoTableRoundModel.findOne({
		game: ROULETTE,
		hash,
		status: "settled",
	})
		.select("+serverSeed +result")
		.lean<RoundRow>();
	if (!(row?.serverSeed && row.result)) {
		return null;
	}
	const computedHash = tableHash(
		row.serverSeed,
		row.publicSeed,
		row.number,
		row.result
	);
	return {
		computedHash,
		hash: row.hash,
		matches: computedHash === row.hash,
		number: row.number,
		pocket: Number(row.result),
		publicSeed: row.publicSeed,
		serverSeed: row.serverSeed,
		settledAt: (row.settledAt ?? row.createdAt).toISOString(),
		table: row.table,
	};
}
