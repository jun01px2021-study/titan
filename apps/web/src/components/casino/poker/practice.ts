// The practice table (#848): one player against five bots, with free coins that
// are worth nothing. It runs in the browser by the same rules as the real
// tables (@hype/contracts/poker-rules); the server and the wallet never hear of
// it. Free of React (practice.test.ts).
import { type Rng, shuffled } from "@hype/contracts/daily-games/rng";
import type { PokerEnded, PokerSeat, PokerView } from "@hype/contracts/poker";
import { finishHand } from "@hype/contracts/poker-pots";
import {
	nextPlaces,
	POKER_LIMITS,
	POKER_SEATS,
	type PokerHand,
	type PokerPlaces,
	type PokerPlay,
	playMove,
	startHand,
} from "@hype/contracts/poker-rules";

type User = NonNullable<PokerSeat["user"]>;

/** Its blinds are the ones of this table. */
export const PRACTICE_TABLE = "reclaimed";
/** What everybody starts with, and gets again when all of it is gone. */
export const PRACTICE_STACK = POKER_LIMITS[PRACTICE_TABLE].max;
/** The player's chair; the bots have the others. */
export const PRACTICE_CHAIR = 0;

/** Names TF2 gives its own bots. */
const BOT_NAMES = [
	"Screamin' Eagles",
	"Chucklenuts",
	"Crazed Gunman",
	"Kaboom!",
	"Still Alive",
];

/** Without a steamId: a bot has no profile to open. */
const BOTS: readonly User[] = BOT_NAMES.map((name, at) => ({
	avatar: "",
	id: `bot-${at + 1}`,
	name,
	nameColor: "",
	steamId: "",
}));

/** Every card once, as the rules write them: "Ah", "Tc". */
export const DECK: readonly string[] = [..."23456789TJQKA"].flatMap((rank) =>
	[..."shdc"].map((suit) => rank + suit)
);

const CHAIRS = Array.from({ length: POKER_SEATS }, (_, place) => place);
/** The board lies in the deck behind two cards for each chair. */
const BOARD_AT = POKER_SEATS * 2;
/** The page only looks at how old a result is, and here it never gets old. */
const NOW = "2000-01-01T00:00:00.000Z";

export interface Practice {
	deck: readonly string[];
	/** The hand that runs, else null. */
	hand: PokerHand | null;
	last: PokerEnded | null;
	number: number;
	places: PokerPlaces | null;
	/** Coins in front of each chair between two hands. */
	stacks: readonly number[];
	step: number;
}

/** Before the first deal: no card is drawn yet, so the server can draw it. */
export const newPractice = (): Practice => ({
	deck: [],
	hand: null,
	last: null,
	number: 0,
	places: null,
	stacks: CHAIRS.map(() => PRACTICE_STACK),
	step: 0,
});

const cardsAt = ({ deck }: Practice, place: number): readonly string[] =>
	deck.slice(place * 2, place * 2 + 2);

const boardOf = ({ deck }: Practice, cards: number): string[] =>
	deck.slice(BOARD_AT, BOARD_AT + cards);

/** Pays a hand that is over and puts its result on the table. */
function settle(game: Practice): Practice {
	const { hand, number, places } = game;
	if (!hand?.over) {
		return game;
	}
	const board = boardOf(game, hand.board);
	const { payouts, seats, shown } = finishHand(hand, board, (place) =>
		cardsAt(game, place)
	);
	return {
		...game,
		hand: null,
		last: {
			board,
			button: places?.button ?? null,
			number,
			seats: seats.map(({ acted, bet, coins, folded, place, stack }) => ({
				hand: {
					acted,
					bet,
					cards: shown.includes(place) ? [...cardsAt(game, place)] : [],
					coins,
					folded,
					payout: payouts.get(place) ?? 0,
				},
				out: false,
				place,
				stack,
				user: null,
			})),
			settledAt: NOW,
		},
		stacks: CHAIRS.map(
			(place) => seats.find((seat) => seat.place === place)?.stack ?? 0
		),
	};
}

/** The next hand. Whoever has no coins left gets new ones first. */
export function dealPractice(game: Practice, rng: Rng): Practice {
	if (game.hand) {
		return game;
	}
	const places = nextPlaces(CHAIRS, game.places);
	const players = CHAIRS.map((place) => ({
		owes: false,
		place,
		stack: game.stacks[place] || PRACTICE_STACK,
	}));
	return settle({
		...game,
		deck: shuffled(rng, DECK),
		hand: startHand(players, places, POKER_LIMITS[PRACTICE_TABLE]),
		number: game.number + 1,
		places,
		step: 0,
	});
}

/** A move of whoever has the turn; one the rules forbid changes nothing. */
export function playPractice(
	game: Practice,
	move: PokerPlay,
	to?: number
): Practice {
	const hand = game.hand ? playMove(game.hand, move, to) : null;
	return hand ? settle({ ...game, hand, step: game.step + 1 }) : game;
}

/** What the player at `place` knows: their own cards and the board. */
export const knownTo = (game: Practice, place: number) => ({
	board: boardOf(game, game.hand?.board ?? 0),
	cards: cardsAt(game, place),
});

const userAt = (place: number, player: User): User | null =>
	place === PRACTICE_CHAIR ? player : (BOTS[place - 1] ?? null);

/** The table as the page draws it. Closed cards of the bots are not in it. */
export function practiceView(game: Practice, player: User): PokerView {
	const { hand, last, number, places, stacks, step } = game;
	const seats = CHAIRS.map((place): PokerSeat => {
		const played = hand?.seats.find((seat) => seat.place === place);
		return {
			hand: played
				? {
						acted: played.acted,
						bet: played.bet,
						cards: [],
						coins: played.coins,
						folded: played.folded,
						payout: 0,
					}
				: null,
			out: false,
			place,
			stack: played ? played.stack : (stacks[place] ?? 0),
			user: userAt(place, player),
		};
	});
	return {
		last: last && {
			...last,
			seats: last.seats.map((seat) => ({
				...seat,
				user: userAt(seat.place, player),
			})),
		},
		mine: PRACTICE_CHAIR,
		now: NOW,
		round: {
			board: boardOf(game, hand?.board ?? 0),
			button: places?.button ?? null,
			endsAt: null,
			hash: "",
			high: hand?.high ?? 0,
			number,
			playing: hand !== null,
			publicSeed: "",
			raise: hand?.raise ?? 0,
			seats,
			step,
			turn: hand?.turn ?? null,
		},
		table: PRACTICE_TABLE,
		tables: [],
	};
}
