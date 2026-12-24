// What the blackjack pages show (#848): the table, the last round, past
// rounds, a player's own rounds and the fairness check. The deck and the seed
// of an open round are never read here, and the hidden card of the dealer is
// only in the deck, so no answer can hold it before the round is over.
import type {
	BlackjackEnded,
	BlackjackHand,
	BlackjackOwnRound,
	BlackjackPastRound,
	BlackjackRound,
	BlackjackSeat,
	BlackjackVerification,
	BlackjackView,
} from "@hype/contracts/blackjack";
import {
	BLACKJACK_TABLES,
	type BlackjackTable,
	handResult,
	splitCards,
} from "@hype/contracts/blackjack-rules";
import type { CursorPage } from "@hype/contracts/pagination";
import {
	CasinoTableRoundModel,
	CasinoTableSeatModel,
	mongoose,
} from "@hype/db";

import { currentRound } from "./blackjack";
import { turnOf } from "./blackjack-play";
import {
	BLACKJACK,
	type RoundRow,
	type SeatRow,
	sharedTable,
} from "./blackjack-rounds";
import {
	NUMBER_DESC,
	numberCursorFilter,
	numberCursorPage,
	userSummaries,
} from "./common";
import { tableHash } from "./table-fair";
import type { ObjectId } from "./types";

const iso = (date: Date | null | undefined) => date?.toISOString() ?? null;

const handsOf = (seat: SeatRow) => seat.hands ?? [];

/** The dealer's cards as a settled seat keeps them; none before that. */
const dealerOf = (seat: SeatRow): string[] =>
	seat.status === "settled" ? splitCards(seat.outcome ?? "") : [];

/** The hands of a seat, with their results once the round is settled. */
function handsView(seat: SeatRow): BlackjackHand[] {
	const dealer = dealerOf(seat);
	const hands = handsOf(seat);
	return hands.map(({ cards, coins, done, doubled }, i) => ({
		cards,
		coins,
		done,
		doubled,
		payout: seat.bets[i]?.payout ?? 0,
		result:
			dealer.length > 0 ? handResult(cards, dealer, hands.length > 1) : null,
	}));
}

const seatFields = (seat: SeatRow) => ({
	coins: seat.coins,
	hands: handsView(seat),
	insurance: seat.insurance ?? null,
	insurancePayout: seat.bets.find((b) => b.spot === "insurance")?.payout ?? 0,
	payout: seat.payout,
});

interface Seated {
	seats: BlackjackSeat[];
	/** User ids in the order of the seats: who the viewer is, for the server. */
	userIds: string[];
}

async function seatsOf(
	roundId: ObjectId
): Promise<Seated & { rows: SeatRow[] }> {
	const rows = await CasinoTableSeatModel.find({ roundId })
		.sort({ position: 1 })
		.lean<SeatRow[]>();
	const users = await userSummaries(rows.map((row) => row.userId));
	return {
		rows,
		seats: rows.map((row) => ({
			...seatFields(row),
			position: row.position,
			user: users.get(String(row.userId)) ?? null,
		})),
		userIds: rows.map((row) => String(row.userId)),
	};
}

async function openView(
	row: RoundRow
): Promise<{ round: BlackjackRound; userIds: string[] }> {
	const { rows, seats, userIds } = await seatsOf(row._id);
	return {
		round: {
			dealer: row.dealer ?? [],
			endsAt: iso(row.closesAt),
			hash: row.hash,
			number: row.number,
			phase: row.phase,
			publicSeed: row.publicSeed,
			seats,
			step: row.step,
			turn:
				row.phase === "playing"
					? turnOf(
							rows.map((seat) => ({ hands: handsOf(seat), insurance: null }))
						)
					: null,
		},
		userIds,
	};
}

async function endedView(
	table: BlackjackTable
): Promise<{ ended: BlackjackEnded; userIds: string[] } | null> {
	const row = await CasinoTableRoundModel.findOne({
		game: BLACKJACK,
		status: "settled",
		table,
	})
		.sort(NUMBER_DESC)
		.lean<RoundRow>();
	if (!row) {
		return null;
	}
	const { seats, userIds } = await seatsOf(row._id);
	return {
		ended: {
			dealer: row.dealer ?? [],
			number: row.number,
			seats,
			settledAt: (row.settledAt ?? row.createdAt).toISOString(),
		},
		userIds,
	};
}

/** The part of a table that is the same for everybody. */
const sharedView = (table: BlackjackTable) =>
	sharedTable(table, async () => {
		const open = await currentRound(table);
		const [now, last, rounds] = await Promise.all([
			openView(open),
			endedView(table),
			CasinoTableRoundModel.find({ game: BLACKJACK, status: "open" })
				.select("seatCount table")
				.lean<Pick<RoundRow, "seatCount" | "table">[]>(),
		]);
		return {
			last,
			now,
			tables: BLACKJACK_TABLES.map((key) => ({
				players: rounds.find((row) => row.table === key)?.seatCount ?? 0,
				table: key,
			})),
		};
	});

const seatOf = (userIds: readonly string[], viewerId: string | null) => {
	const position = viewerId ? userIds.indexOf(viewerId) : -1;
	return position < 0 ? null : position;
};

/** A table as the page shows it, and where the viewer sits. */
export async function getTable(
	table: BlackjackTable,
	viewerId: string | null
): Promise<BlackjackView> {
	const { last, now, tables } = await sharedView(table);
	return {
		last: last?.ended ?? null,
		mine: seatOf(now.userIds, viewerId),
		mineLast: seatOf(last?.userIds ?? [], viewerId),
		now: new Date().toISOString(),
		round: now.round,
		table,
		tables,
	};
}

/** Rounds of a table that are over, newest first. */
export async function getHistory(
	table: BlackjackTable,
	cursor: string | undefined,
	limit: number
): Promise<CursorPage<BlackjackPastRound>> {
	const rows = await CasinoTableRoundModel.find({
		game: BLACKJACK,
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
			dealer: row.dealer ?? [],
			hash: row.hash,
			number: row.number,
			payout: row.payout,
			players: row.seatCount,
			settledAt: (row.settledAt ?? row.createdAt).toISOString(),
			table: row.table,
		}))
	);
}

/** The rounds a player sat in, at every table, newest first. */
export async function getOwnRounds(
	userId: string,
	cursor: string | undefined,
	limit: number
): Promise<CursorPage<BlackjackOwnRound>> {
	const rows = await CasinoTableSeatModel.find({
		game: BLACKJACK,
		userId: new mongoose.Types.ObjectId(userId),
		...numberCursorFilter(cursor),
	})
		.sort(NUMBER_DESC)
		.limit(limit + 1)
		.lean<SeatRow[]>();
	return numberCursorPage(rows, limit, (page) =>
		page.map((seat) => ({
			...seatFields(seat),
			dealer: dealerOf(seat),
			id: String(seat._id),
			number: seat.number,
			settledAt: iso(seat.settledAt),
			status: seat.status,
			table: seat.table,
		}))
	);
}

/** The deck and the seeds of a round that is over, and its hash made again. */
export async function verifyRound(
	hash: string
): Promise<BlackjackVerification | null> {
	const row = await CasinoTableRoundModel.findOne({
		game: BLACKJACK,
		hash,
		status: "settled",
	})
		.select("+serverSeed +result")
		.lean<RoundRow>();
	if (!(row?.serverSeed && row.result)) {
		return null;
	}
	const seats = await CasinoTableSeatModel.find({ roundId: row._id })
		.sort({ position: 1 })
		.lean<SeatRow[]>();
	const computedHash = tableHash(
		row.serverSeed,
		row.publicSeed,
		row.number,
		row.result
	);
	return {
		computedHash,
		dealer: row.dealer ?? [],
		deck: row.result,
		hands: seats.map((seat) => handsOf(seat).map(({ cards }) => cards)),
		hash: row.hash,
		matches: computedHash === row.hash,
		number: row.number,
		publicSeed: row.publicSeed,
		serverSeed: row.serverSeed,
		settledAt: (row.settledAt ?? row.createdAt).toISOString(),
		table: row.table,
	};
}
