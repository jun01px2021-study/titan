// Answers of the server for the tests of the poker page (#848).
import type {
	PokerEnded,
	PokerRound,
	PokerSeat,
	PokerView,
} from "@hype/contracts/poker";

type Hand = NonNullable<PokerSeat["hand"]>;

/** Cards in front of a player who put in 10 coins. */
export const handOf = (rest: Partial<Hand> = {}): Hand => ({
	acted: false,
	bet: 0,
	cards: [],
	coins: 10,
	folded: false,
	payout: 0,
	...rest,
});

/** A player with 100 coins; without `hand` they wait for the next one. */
export const seatOf = (
	place: number,
	hand: Hand | null = null,
	rest: Partial<PokerSeat> = {}
): PokerSeat => ({
	hand,
	out: false,
	place,
	stack: 100,
	user: {
		avatar: "",
		id: `user-${place}`,
		name: `Player ${place + 1}`,
		nameColor: "",
		steamId: "",
	},
	...rest,
});

/** Hand 5 of the Scrap table; without `round` every chair is free. */
export const viewOf = (
	round: Partial<PokerRound> = {},
	rest: Partial<PokerView> = {}
): PokerView => ({
	last: null,
	mine: null,
	now: "2030-01-01T00:00:00.000Z",
	round: {
		board: [],
		button: null,
		endsAt: null,
		hash: "",
		high: 0,
		number: 5,
		playing: false,
		publicSeed: "",
		raise: 2,
		seats: [],
		step: 0,
		turn: null,
		...round,
	},
	table: "scrap",
	tables: [],
	...rest,
});

/** Hand 4, over since three seconds. */
export const endedOf = (
	seats: PokerSeat[],
	board: string[] = []
): PokerEnded => ({
	board,
	button: 0,
	number: 4,
	seats,
	settledAt: "2029-12-31T23:59:57.000Z",
});
