import {
	type BlackjackSuit,
	cardName,
	cardRank,
	cardSuit,
} from "@hype/contracts/blackjack-rules";
import { cn } from "@hype/ui/lib/utils";
import type { CSSProperties } from "react";

import "./blackjack.css";

const SUITS: Record<BlackjackSuit, string> = {
	clubs:
		"M12 2a4.6 4.6 0 0 1 4.1 6.7 4.6 4.6 0 1 1-3.1 8.2L14.5 22h-5l1.5-5.1a4.6 4.6 0 1 1-3.1-8.2A4.6 4.6 0 0 1 12 2Z",
	diamonds: "M12 2 20 12 12 22 4 12Z",
	hearts:
		"M12 21C7 17 2.5 13 2.5 8.5A5 5 0 0 1 12 6a5 5 0 0 1 9.5 2.5C21.5 13 17 17 12 21Z",
	spades:
		"M12 2C8 7 3 10 3 14.5a4.5 4.5 0 0 0 8 2.8L9.5 22h5L13 17.3a4.5 4.5 0 0 0 8-2.8C21 10 16 7 12 2Z",
};

function Suit({
	className,
	suit,
}: {
	className?: string;
	suit: BlackjackSuit;
}) {
	return (
		<svg
			aria-hidden="true"
			className={className}
			fill="currentColor"
			viewBox="0 0 24 24"
		>
			<path d={SUITS[suit]} />
		</svg>
	);
}

const dealt = (seconds: number) =>
	({ "--deal": `${seconds}s` }) as CSSProperties;

/** One open card, named for screen readers. */
export function PlayingCard({
	card,
	delay,
	small,
}: {
	card: string;
	/** Seconds until it is dealt. */
	delay: number;
	small: boolean;
}) {
	const suit = cardSuit(card);
	return (
		<span
			className="blackjack-card"
			data-small={small ? "" : undefined}
			data-suit={suit}
			style={dealt(delay)}
		>
			<span aria-hidden="true" className="blackjack-corner">
				{cardRank(card)}
				<Suit suit={suit} />
			</span>
			{small ? null : <Suit className="blackjack-pip" suit={suit} />}
			<span className="sr-only">{cardName(card)}</span>
		</span>
	);
}

/** From here on the cards of a hand lie closer together, to fit a phone. */
const MANY = 6;

const overlap = (count: number, small: boolean): string => {
	if (small) {
		return count < MANY ? "-ml-4" : "-ml-5";
	}
	return count < MANY ? "-ml-7" : "-ml-8";
};

const noDelay = () => 0;

/** Cards on top of each other; the rank of each one stays in sight. */
export function CardRow({
	cards,
	className,
	delayOf = noDelay,
	hidden = false,
	label,
	small = false,
}: {
	cards: readonly string[];
	className?: string;
	/** Seconds until card `at` is dealt, counted from 0. */
	delayOf?: (at: number) => number;
	/** One more card lies face down; nobody has been told which. */
	hidden?: boolean;
	label: string;
	small?: boolean;
}) {
	const next = overlap(cards.length, small);
	const placed = cards.map((card, at) => ({ at, card, id: `${at}-${card}` }));
	return (
		<ul aria-label={label} className={cn("flex", className)}>
			{placed.map(({ at, card, id }) => (
				<li className={cn("shrink-0", at > 0 && next)} key={id}>
					<PlayingCard card={card} delay={delayOf(at)} small={small} />
				</li>
			))}
			{hidden ? (
				<li className={cn("shrink-0", next)}>
					<span
						className="blackjack-card blackjack-back"
						data-small={small ? "" : undefined}
						style={dealt(delayOf(cards.length))}
					>
						<span className="sr-only">Hidden card</span>
					</span>
				</li>
			) : null}
		</ul>
	);
}
