// The hands of poker (#848) as they are stored: the deck is shuffled with the
// round (./poker-fair.ts), a step loads the whole hand and the stacks at the
// table, and `store` writes it back. The hand that ends pays its pots into the
// stacks; coins only reach a wallet when a player leaves (./poker-stacks.ts).
//
// The deck is in `result`, which no read selects unless it asks for it: here,
// and in the fairness check of a hand that is over. The two cards of a seat are
// in `hole`, which only the player's own reads select. What a hand shows to
// others is in `board` and, after a showdown, in `cards`.
import { blackjackDecks, splitCards } from "@hype/contracts/blackjack-rules";
import { finishHand } from "@hype/contracts/poker-pots";
import {
	chairsOn,
	POKER_LIMITS,
	POKER_MISSES,
	POKER_TURN_MS,
	type PokerHand,
	type PokerPlaces,
	type PokerSeatState,
	type PokerTable,
} from "@hype/contracts/poker-rules";
import {
	type CasinoRoundPhase,
	type CasinoRoundStatus,
	CasinoTableRoundModel,
	CasinoTableSeatModel,
	CasinoTableStackModel,
} from "@hype/db";
import { shuffle } from "@hype/db/lib/fair";

import { nextSequence } from "./common";
import { boardAt, holeAt, newPokerRecord } from "./poker-fair";
import {
	giveChairAway,
	nextDeal,
	POKER,
	type StackRow,
	stacksAt,
	standUp,
} from "./poker-stacks";
import { findOrOpen } from "./table-rounds";
import type { ObjectId, Session } from "./types";

/** `PokerHand` as stored; before the deal, the places of the hand before. */
interface HandRow extends PokerPlaces {
	aggressor?: number | null;
	high: number;
	raise: number;
	turn?: number | null;
}

export interface RoundRow {
	_id: ObjectId;
	board?: string[] | null;
	closesAt?: Date | null;
	coins: number;
	createdAt: Date;
	hand?: HandRow | null;
	hash: string;
	number: number;
	payout: number;
	phase: CasinoRoundPhase;
	publicSeed: string;
	result?: string;
	seatCount: number;
	serverSeed?: string;
	settledAt?: Date | null;
	status: CasinoRoundStatus;
	step: number;
	table: PokerTable;
}

export interface SeatRow {
	_id: ObjectId;
	cards?: string[] | null;
	coins: number;
	/** Only in the player's own reads. */
	hole?: string[] | null;
	number: number;
	payout: number;
	poker?: {
		acted: boolean;
		bet: number;
		folded: boolean;
		missed?: boolean | null;
		stack?: number | null;
	} | null;
	position: number;
	roundId: ObjectId;
	settledAt?: Date | null;
	status: CasinoRoundStatus;
	table: PokerTable;
	userId: ObjectId;
}

/* ------------------------------- the rounds ------------------------------- */

/** The 52 cards, in no order that matters: they are shuffled. */
const DECK = blackjackDecks().slice(0, 52);

export const placesOf = (round: RoundRow): PokerPlaces | null =>
	round.hand
		? {
				big: round.hand.big,
				button: round.hand.button,
				small: round.hand.small,
			}
		: null;

/**
 * Open the next hand of `table`: its deck is shuffled here. `last` is where the
 * button and the blinds were. It is dealt after a pause, when two are ready.
 */
export async function openRound(
	table: PokerTable,
	session: Session,
	now: Date,
	last: PokerPlaces | null
): Promise<void> {
	const number = await nextSequence("seq:poker", session);
	const closesAt = nextDeal(await stacksAt(table, session), now);
	await CasinoTableRoundModel.create(
		[
			{
				...newPokerRecord(number, shuffle(DECK).join("")),
				...(closesAt ? { closesAt } : {}),
				...(last ? { hand: { ...last, high: 0, raise: 0 } } : {}),
				createdAt: now,
				game: POKER,
				number,
				phase: "betting",
				step: 0,
				table,
			},
		],
		{ session }
	);
}

export const ensureOpenRound = (table: PokerTable): Promise<RoundRow> =>
	findOrOpen(
		async () =>
			await CasinoTableRoundModel.findOne({
				game: POKER,
				status: "open",
				table,
			}).lean<RoundRow>(),
		(session) => openRound(table, session, new Date(), null),
		`poker hand at ${table}`
	);

/* ------------------------------- the hand on ------------------------------ */

export interface LoadedHand {
	deck: string[];
	round: RoundRow;
	/** Who was dealt in, the first left of the button first. */
	seats: SeatRow[];
	/** Everybody at the table, also between two hands. */
	stacks: StackRow[];
}

/** The seats of a hand in the order they were dealt to. */
export const inOrder = (round: RoundRow, seats: SeatRow[]): SeatRow[] => {
	const button = round.hand?.button ?? 0;
	return [...seats].sort(
		(a, b) => chairsOn(button, a.position) - chairsOn(button, b.position)
	);
};

/** An open round with its deck, its seats and the stacks at the table. */
export async function load(
	filter: Record<string, unknown>,
	session: Session
): Promise<LoadedHand | null> {
	const round = await CasinoTableRoundModel.findOne({
		...filter,
		game: POKER,
		status: "open",
	})
		.select("+result")
		.session(session)
		.lean<RoundRow>();
	if (!round?.result) {
		return null;
	}
	const seats = await CasinoTableSeatModel.find({ roundId: round._id })
		.session(session)
		.lean<SeatRow[]>();
	const stacks = await stacksAt(round.table, session);
	return {
		deck: splitCards(round.result),
		round,
		seats: inOrder(round, seats),
		stacks,
	};
}

/** Nobody can take a chair of a hand that runs, so this is the same visit. */
export const stackOf = (
	stacks: readonly StackRow[],
	seat: Pick<SeatRow, "position" | "userId">
): StackRow | undefined =>
	stacks.find(
		(stack) =>
			stack.position === seat.position && stack.userId.equals(seat.userId)
	);

export const handOf = ({ round, seats, stacks }: LoadedHand): PokerHand => ({
	aggressor: round.hand?.aggressor ?? null,
	big: POKER_LIMITS[round.table].big,
	board: round.board?.length ?? 0,
	high: round.hand?.high ?? 0,
	over: null,
	raise: round.hand?.raise ?? 0,
	seats: seats.map((seat) => ({
		acted: seat.poker?.acted ?? false,
		bet: seat.poker?.bet ?? 0,
		coins: seat.coins,
		folded: seat.poker?.folded ?? false,
		place: seat.position,
		stack: stackOf(stacks, seat)?.coins ?? 0,
	})),
	turn: round.hand?.turn ?? null,
});

/** The last decision of a hand, and whether the time ran out on it. */
export interface Decision {
	missed: boolean;
	place: number;
}

interface Ending {
	payouts: Map<number, number>;
	seats: PokerSeatState[];
	shown: number[];
}

const sumOf = (values: readonly number[]) =>
	values.reduce((sum, value) => sum + value, 0);

/** Coins in the stacks and the pots of a hand; never changes inside it. */
const coinsIn = (seats: readonly Pick<PokerSeatState, "coins" | "stack">[]) =>
	sumOf(seats.map(({ coins, stack }) => coins + stack));

/** Pay the pots of a hand that is over, on paper; null while it runs. */
function endOf(
	{ deck }: LoadedHand,
	hand: PokerHand,
	board: string[]
): Ending | null {
	if (!hand.over) {
		return null;
	}
	const cards = new Map(
		hand.seats.map(({ place }, i) => [
			place,
			holeAt(i, hand.seats.length).map((at) => deck[at] ?? ""),
		])
	);
	return finishHand(hand, board, (place) => cards.get(place) ?? []);
}

/** No step may make coins or lose them: then nothing at all is written. */
function assertConserved(
	loaded: LoadedHand,
	hand: PokerHand,
	end: Ending | null
) {
	const before = coinsIn(handOf(loaded).seats);
	const after = end
		? sumOf(end.seats.map((seat) => seat.stack))
		: coinsIn(hand.seats);
	const pots = end ? sumOf(end.seats.map((seat) => seat.coins)) : 0;
	const paid = end ? sumOf([...end.payouts.values()]) : 0;
	const whole = (end?.seats ?? hand.seats).every(
		({ coins, stack }) =>
			Number.isSafeInteger(coins) &&
			Number.isSafeInteger(stack) &&
			coins >= 0 &&
			stack >= 0
	);
	if (!(whole && before === after && pots === paid)) {
		throw new Error(
			`Poker hand #${loaded.round.number}: ${before} -> ${after}, ${pots} -> ${paid}`
		);
	}
}

/** When the hand goes on by itself after this step. */
function nextEnd(round: RoundRow, hand: PokerHand, now: Date): Date {
	// Somebody left while another player thinks: the clock of that turn goes on.
	const sameTurn =
		round.phase === "playing" &&
		round.hand?.turn === hand.turn &&
		round.board?.length === hand.board;
	return sameTurn && round.closesAt
		? round.closesAt
		: new Date(now.getTime() + POKER_TURN_MS);
}

/** The moment and the transaction of one step. */
export interface At {
	now: Date;
	session: Session;
}

type Missed = (seat: SeatRow) => boolean | null | undefined;

/** Write the coins and the state of every stack in the hand. */
async function storeStacks(
	{ seats, stacks }: LoadedHand,
	after: readonly PokerSeatState[],
	ended: boolean,
	missed: Missed,
	{ now, session }: At
): Promise<void> {
	const rows = seats.flatMap((seat, i) => {
		const stack = stackOf(stacks, seat);
		const { folded, stack: coins } = after[i] as PokerSeatState;
		if (!stack) {
			return [];
		}
		const last = ended ? missed(seat) : null;
		const missedNow = last ? stack.misses + 1 : 0;
		const misses = typeof last === "boolean" ? missedNow : stack.misses;
		return [{ coins, folded, misses, stack }];
	});
	if (rows.length === 0) {
		return;
	}
	await CasinoTableStackModel.bulkWrite(
		rows.map(({ coins, misses, stack }) => ({
			updateOne: {
				filter: { _id: stack._id },
				update: {
					$set: {
						coins,
						misses,
						owes: false,
						// Nothing left to play with: the chair is kept for a top-up.
						...(ended && coins === 0
							? { outSince: stack.outSince ?? now }
							: {}),
					},
				},
			},
		})),
		{ session }
	);
	// One session, one write at a time.
	for (const { folded, misses, stack } of rows) {
		if (stack.leaving && (ended || folded)) {
			// biome-ignore lint/performance/noAwaitInLoops: one transaction
			await standUp(stack._id, session);
		} else if (ended && misses >= POKER_MISSES) {
			await giveChairAway(
				stack._id,
				"You missed two hands in a row, so your chair was given away.",
				now,
				session
			);
		}
	}
}

/** Write what each player did, and what they got when the hand is over. */
async function storeSeats(
	{ deck, seats }: LoadedHand,
	after: readonly PokerSeatState[],
	end: Ending | null,
	missed: Missed,
	{ now, session }: At
): Promise<void> {
	const ending = (seat: SeatRow, i: number) => ({
		payout: end?.payouts.get(seat.position) ?? 0,
		settledAt: now,
		status: "settled" as const,
		// Only a hand that is shown is ever copied to `cards`.
		...(end?.shown.includes(seat.position)
			? { cards: holeAt(i, seats.length).map((at) => deck[at] ?? "") }
			: {}),
	});
	await CasinoTableSeatModel.bulkWrite(
		seats.map((seat, i) => {
			const { acted, bet, coins, folded, stack } = after[i] as PokerSeatState;
			const poker = {
				acted,
				bet,
				folded,
				missed: missed(seat) ?? null,
				stack: end ? stack : null,
			};
			return {
				updateOne: {
					filter: { _id: seat._id },
					update: { $set: { coins, poker, ...(end ? ending(seat, i) : {}) } },
				},
			};
		}),
		{ session }
	);
}

/**
 * Write one step of a hand. When it was the last one, the pots go into the
 * stacks, who left is paid, and the next hand opens. False when somebody else
 * moved the hand on.
 */
export async function store(
	loaded: LoadedHand,
	places: PokerPlaces,
	hand: PokerHand,
	at: At,
	decision?: Decision
): Promise<boolean> {
	const { deck, round, seats } = loaded;
	const { now, session } = at;
	const board = boardAt(hand.board, seats.length).map((i) => deck[i] ?? "");
	const end = endOf(loaded, hand, board);
	assertConserved(loaded, hand, end);
	const after = end?.seats ?? hand.seats;
	const { aggressor, high, raise, turn } = hand;
	// Before anything is paid: whoever does not write this step pays nothing.
	const written = await CasinoTableRoundModel.updateOne(
		{ _id: round._id, status: "open", step: round.step },
		{
			$set: {
				board,
				coins: sumOf(after.map((seat) => seat.coins)),
				hand: { ...places, aggressor, high, raise, turn },
				phase: "playing",
				seatCount: seats.length,
				step: round.step + 1,
				...(end
					? {
							payout: sumOf([...end.payouts.values()]),
							settledAt: now,
							status: "settled",
						}
					: { closesAt: nextEnd(round, hand, now) }),
			},
		},
		{ session }
	);
	if (written.modifiedCount !== 1) {
		return false;
	}
	const missed = (seat: SeatRow) =>
		decision?.place === seat.position ? decision.missed : seat.poker?.missed;
	await storeSeats(loaded, after, end, missed, at);
	await storeStacks(loaded, after, end !== null, missed, at);
	if (end) {
		await openRound(round.table, session, now, places);
	}
	return true;
}
