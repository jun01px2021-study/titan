// Answers of the server for the tests of the blackjack page (#848).
import type {
	BlackjackHand,
	BlackjackRound,
	BlackjackSeat,
	BlackjackView,
} from "@hype/contracts/blackjack";
import { splitCards } from "@hype/contracts/blackjack-rules";

/** A hand of 10 coins; `cards` as "AhTc". */
export const handOf = (
	cards: string,
	rest: Partial<BlackjackHand> = {}
): BlackjackHand => ({
	cards: splitCards(cards),
	coins: 10,
	done: false,
	doubled: false,
	payout: 0,
	result: null,
	...rest,
});

export const seatOf = (
	position: number,
	hands: BlackjackHand[],
	rest: Partial<BlackjackSeat> = {}
): BlackjackSeat => ({
	coins: hands.reduce((sum, { coins }) => sum + coins, 0),
	hands,
	insurance: null,
	insurancePayout: 0,
	payout: 0,
	position,
	user: {
		avatar: "",
		id: `user-${position}`,
		name: `Player ${position + 1}`,
		nameColor: "",
		steamId: "",
	},
	...rest,
});

/** Round 5 of the Scrap table; without `round` nobody has bet yet. */
export const viewOf = (
	round: Partial<BlackjackRound> = {},
	rest: Partial<BlackjackView> = {}
): BlackjackView => ({
	last: null,
	mine: null,
	mineLast: null,
	now: "2030-01-01T00:00:00.000Z",
	round: {
		dealer: [],
		endsAt: null,
		hash: "",
		number: 5,
		phase: "betting",
		publicSeed: "",
		seats: [],
		step: 0,
		turn: null,
		...round,
	},
	table: "scrap",
	tables: [],
	...rest,
});
