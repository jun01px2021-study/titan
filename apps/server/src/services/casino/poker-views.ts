// What the poker pages show (#848): the table, the last hand, past hands, a
// player's own hands and both fairness checks.
//
// The two cards of a player are in `hole`. Only the three reads that take the
// id of that player select it (`getCards`, `getOwnHands`, `verifyOwnHand`), and
// none of them is cached. Everything else shows `cards`, which holds a hand
// only after it was shown at the end.
import type { CursorPage } from "@hype/contracts/pagination";
import type {
	PokerCards,
	PokerEnded,
	PokerOpenCard,
	PokerOwnHand,
	PokerOwnVerification,
	PokerPastHand,
	PokerRound,
	PokerSeat,
	PokerVerification,
	PokerView,
} from "@hype/contracts/poker";
import { POKER_TABLES, type PokerTable } from "@hype/contracts/poker-rules";
import {
	CasinoTableRoundModel,
	CasinoTableSeatModel,
	CasinoTableStackModel,
	mongoose,
} from "@hype/db";

import {
	NUMBER_DESC,
	numberCursorFilter,
	numberCursorPage,
	type UserSummary,
	userSummaries,
} from "./common";
import { currentRound } from "./poker";
import {
	boardAt,
	cardHash,
	deckHash,
	holeAt,
	locksOf,
	openCards,
	type SecretDeck,
} from "./poker-fair";
import {
	ensureOpenRound,
	inOrder,
	type RoundRow,
	type SeatRow,
} from "./poker-rounds";
import { POKER, type StackRow, sharedTable, stacksAt } from "./poker-stacks";
import type { ObjectId } from "./types";

const idOf = (userId: string) => new mongoose.Types.ObjectId(userId);

const endOf = (row: { createdAt: Date; settledAt?: Date | null }): string =>
	(row.settledAt ?? row.createdAt).toISOString();

const byPlace = (a: PokerSeat, b: PokerSeat) => a.place - b.place;

/** Never `hole`: this read is for everybody. */
const seatsOf = (roundId: ObjectId): Promise<SeatRow[]> =>
	CasinoTableSeatModel.find({ roundId }).lean<SeatRow[]>().exec();

/* -------------------------------- the table ------------------------------- */

const handView = (seat: SeatRow): PokerSeat["hand"] => ({
	acted: seat.poker?.acted ?? false,
	bet: seat.poker?.bet ?? 0,
	cards: seat.cards ?? [],
	coins: seat.coins,
	folded: seat.poker?.folded ?? false,
	payout: seat.payout,
});

type Users = ReadonlyMap<string, UserSummary>;

/** Everybody at the table, and who left it while the hand runs. */
function openSeats(
	stacks: readonly StackRow[],
	seats: readonly SeatRow[],
	users: Users
): PokerSeat[] {
	const inHand = new Map(seats.map((seat) => [seat.position, seat]));
	const taken = new Set(stacks.map((stack) => stack.position));
	const sitting = stacks.map((stack): PokerSeat => {
		const seat = inHand.get(stack.position);
		return {
			hand: seat ? handView(seat) : null,
			out: stack.leaving || Boolean(stack.outSince),
			place: stack.position,
			stack: stack.coins,
			user: users.get(String(stack.userId)) ?? null,
		};
	});
	const gone = seats
		.filter((seat) => !taken.has(seat.position))
		.map(
			(seat): PokerSeat => ({
				hand: handView(seat),
				out: true,
				place: seat.position,
				stack: 0,
				user: users.get(String(seat.userId)) ?? null,
			})
		);
	return [...sitting, ...gone].sort(byPlace);
}

/** The open hand, and who sits where: that part is only for the server. */
async function openView(
	row: RoundRow
): Promise<{ places: Map<string, number>; round: PokerRound }> {
	const [stacks, seats] = await Promise.all([
		stacksAt(row.table),
		seatsOf(row._id),
	]);
	const users = await userSummaries(
		[...stacks, ...seats].map(({ userId }) => userId)
	);
	const playing = row.phase === "playing";
	return {
		places: new Map(
			stacks.map((stack) => [String(stack.userId), stack.position])
		),
		round: {
			board: row.board ?? [],
			button: row.hand?.button ?? null,
			endsAt: row.closesAt?.toISOString() ?? null,
			hash: row.hash,
			high: playing ? (row.hand?.high ?? 0) : 0,
			number: row.number,
			playing,
			publicSeed: row.publicSeed,
			raise: playing ? (row.hand?.raise ?? 0) : 0,
			seats: openSeats(stacks, seats, users),
			step: row.step,
			turn: playing ? (row.hand?.turn ?? null) : null,
		},
	};
}

async function lastView(table: PokerTable): Promise<PokerEnded | null> {
	const row = await CasinoTableRoundModel.findOne({
		game: POKER,
		status: "settled",
		table,
	})
		.sort(NUMBER_DESC)
		.lean<RoundRow>();
	if (!row) {
		return null;
	}
	const seats = await seatsOf(row._id);
	const users = await userSummaries(seats.map(({ userId }) => userId));
	return {
		board: row.board ?? [],
		button: row.hand?.button ?? null,
		number: row.number,
		seats: seats
			.map(
				(seat): PokerSeat => ({
					hand: handView(seat),
					out: false,
					place: seat.position,
					stack: seat.poker?.stack ?? 0,
					user: users.get(String(seat.userId)) ?? null,
				})
			)
			.sort(byPlace),
		settledAt: endOf(row),
	};
}

/** The part of a table that is the same for everybody. */
const sharedView = (table: PokerTable) =>
	sharedTable(table, async () => {
		const row = await currentRound(table);
		const [open, last, stacks] = await Promise.all([
			openView(row),
			lastView(table),
			CasinoTableStackModel.find({ game: POKER })
				.select("table")
				.lean<Pick<StackRow, "table">[]>(),
		]);
		return {
			...open,
			last,
			tables: POKER_TABLES.map((key) => ({
				players: stacks.filter((stack) => stack.table === key).length,
				table: key,
			})),
		};
	});

/** A table as the page shows it, and where the viewer sits. */
export async function getTable(
	table: PokerTable,
	viewerId: string | null
): Promise<PokerView> {
	const { last, places, round, tables } = await sharedView(table);
	return {
		last,
		mine: viewerId === null ? null : (places.get(viewerId) ?? null),
		now: new Date().toISOString(),
		round,
		table,
		tables,
	};
}

/** The two cards of `userId` in the hand that runs at a table. Not cached. */
export async function getCards(
	userId: string,
	table: PokerTable
): Promise<PokerCards> {
	const round = await ensureOpenRound(table);
	const seat = await CasinoTableSeatModel.findOne({
		roundId: round._id,
		userId: idOf(userId),
	})
		.select("+hole")
		.lean<SeatRow>();
	return { cards: seat?.hole ?? [], round: round.number };
}

/* -------------------------------- past hands ------------------------------ */

/** Hands of a table that are over, newest first. */
export async function getHistory(
	table: PokerTable,
	cursor: string | undefined,
	limit: number
): Promise<CursorPage<PokerPastHand>> {
	const rows = await CasinoTableRoundModel.find({
		game: POKER,
		status: "settled",
		table,
		...numberCursorFilter(cursor),
	})
		.sort(NUMBER_DESC)
		.limit(limit + 1)
		.lean<RoundRow[]>();
	return numberCursorPage(rows, limit, (page) =>
		page.map((row) => ({
			board: row.board ?? [],
			coins: row.coins,
			hash: row.hash,
			number: row.number,
			players: row.seatCount,
			settledAt: endOf(row),
			table: row.table,
		}))
	);
}

/** The hands a player was dealt in, once they are over, newest first. */
export async function getOwnHands(
	userId: string,
	cursor: string | undefined,
	limit: number
): Promise<CursorPage<PokerOwnHand>> {
	const rows = await CasinoTableSeatModel.find({
		game: POKER,
		status: { $ne: "open" },
		userId: idOf(userId),
		...numberCursorFilter(cursor),
	})
		.select("+hole")
		.sort(NUMBER_DESC)
		.limit(limit + 1)
		.lean<(SeatRow & { createdAt: Date })[]>();
	return numberCursorPage(rows, limit, async (page) => {
		const rounds = await CasinoTableRoundModel.find({
			_id: { $in: page.map((seat) => seat.roundId) },
		})
			.select("board hash")
			.lean<Pick<RoundRow, "_id" | "board" | "hash">[]>();
		const byId = new Map(rounds.map((round) => [String(round._id), round]));
		return page.map((seat) => {
			const round = byId.get(String(seat.roundId));
			return {
				board: round?.board ?? [],
				cards: seat.hole ?? [],
				coins: seat.coins,
				folded: seat.poker?.folded ?? false,
				hash: round?.hash ?? "",
				id: String(seat._id),
				number: seat.number,
				payout: seat.payout,
				settledAt: endOf(seat),
				status:
					seat.status === "refunded"
						? ("refunded" as const)
						: ("settled" as const),
				table: seat.table,
			};
		});
	});
}

/* -------------------------------- fairness -------------------------------- */

interface EndedHand {
	row: RoundRow;
	/** In the order they were dealt to. */
	seats: SeatRow[];
	/** Never leaves this file: it holds the folded cards and the seed. */
	secret: SecretDeck;
}

/** A hand that was played to its end, with its deck. */
async function endedHand(hash: string): Promise<EndedHand | null> {
	const row = await CasinoTableRoundModel.findOne({
		game: POKER,
		hash,
		status: "settled",
	})
		.select("+result +serverSeed")
		.lean<RoundRow>();
	if (!(row?.result && row.serverSeed)) {
		return null;
	}
	const { number, result, serverSeed } = row;
	return {
		row,
		seats: inOrder(row, await seatsOf(row._id)),
		secret: { number, result, serverSeed },
	};
}

const sameCards = (
	open: readonly PokerOpenCard[],
	cards: readonly string[]
): boolean => open.map(({ card }) => card).join("") === cards.join("");

/**
 * The locks of a whole deck and what opens the cards everybody saw. The seed
 * and the rest of the deck stay out of it: they would show the folded hands.
 */
export async function verifyHand(
	hash: string
): Promise<PokerVerification | null> {
	const ended = await endedHand(hash);
	if (!ended) {
		return null;
	}
	const { row, seats, secret } = ended;
	const deck = locksOf(secret);
	const computedHash = deckHash(row.publicSeed, row.number, deck);
	const stored = row.board ?? [];
	const board = openCards(secret, boardAt(stored.length, seats.length));
	const hands = seats.flatMap((seat, i) =>
		seat.cards?.length
			? [
					{
						cards: seat.cards,
						open: openCards(secret, holeAt(i, seats.length)),
					},
				]
			: []
	);
	const shown = hands.map(({ open }) => open);
	const matches =
		computedHash === row.hash &&
		sameCards(board, stored) &&
		hands.every(({ cards, open }) => sameCards(open, cards)) &&
		[...board, ...shown.flat()].every(
			(card) => cardHash(row.number, card) === deck[card.position - 1]
		);
	return {
		board,
		computedHash,
		deck,
		hash: row.hash,
		matches,
		number: row.number,
		publicSeed: row.publicSeed,
		settledAt: endOf(row),
		shown,
		table: row.table,
	};
}

/** What opens the two cards `userId` had, folded or not, once it is over. */
export async function verifyOwnHand(
	userId: string,
	hash: string
): Promise<PokerOwnVerification | null> {
	const ended = await endedHand(hash);
	const index =
		ended?.seats.findIndex((seat) => String(seat.userId) === userId) ?? -1;
	if (!ended || index < 0) {
		return null;
	}
	return {
		cards: openCards(ended.secret, holeAt(index, ended.seats.length)),
	};
}
