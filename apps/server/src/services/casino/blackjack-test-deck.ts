// A deck with chosen cards on top (#848), for the tests of blackjack: name the
// hands and the cards that are drawn, and this puts them in the order they are
// dealt in.
import { BLACKJACK_DECKS } from "@hype/contracts/blackjack-rules";

interface Stack {
	/** The open card, then the hidden one: "9s Tc". */
	dealer: string;
	/** Every card after the first deal, in order. */
	draws?: string;
	/** The first two cards of each seat. */
	seats: string[];
}

const cardsOf = (text: string) => text.split(" ").filter(Boolean);

export function stackDeck({ dealer, draws = "", seats }: Stack): string {
	const hands = [...seats, dealer].map(cardsOf);
	const top = [
		...hands.map(([first = ""]) => first),
		...hands.map(([, second = ""]) => second),
		...cardsOf(draws),
	];
	return top.join("").padEnd(BLACKJACK_DECKS * 52 * 2, "2c");
}
