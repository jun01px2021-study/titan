// A poker deck with chosen cards on top (#848), for the tests: name the hands
// and the board, and this puts them in the order they are dealt in. The rest of
// the 52 cards follows, so that no card is there twice.
import { blackjackDecks } from "@hype/contracts/blackjack-rules";

interface Stack {
	/** The five cards of the board: "2h 7d 9s Jh 3s". */
	board: string;
	/** The two cards of each seat, the first left of the button first. */
	seats: string[];
}

const cardsOf = (text: string) => text.split(" ").filter(Boolean);

export function stackDeck({ board, seats }: Stack): string {
	const hands = seats.map(cardsOf);
	const top = [
		...hands.map(([first = ""]) => first),
		...hands.map(([, second = ""]) => second),
		...cardsOf(board),
	];
	const rest = blackjackDecks()
		.slice(0, 52)
		.filter((card) => !top.includes(card));
	return [...top, ...rest].join("");
}
