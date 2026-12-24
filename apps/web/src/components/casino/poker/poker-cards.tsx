import { cn } from "@hype/ui/lib/utils";

import { PlayingCard } from "../blackjack/playing-card";

import "./poker.css";

/** Cards of the winning hand stay bright; the others step back. */
export type WinningCards = ReadonlySet<string> | null;

const noDelay = () => 0;

/** Open cards: the board, or the two cards of a player. */
export function PokerCardRow({
	cards,
	className,
	delayOf = noDelay,
	label,
	next,
	small = false,
	win,
}: {
	cards: readonly string[];
	className?: string;
	/** Seconds until card `at` is dealt, counted from 0. */
	delayOf?: (at: number) => number;
	label: string;
	/** The space before each card after the first. */
	next: string;
	small?: boolean;
	win: WinningCards;
}) {
	return (
		<ul aria-label={label} className={cn("flex", className)}>
			{cards.map((card, at) => (
				<li
					className={cn(
						"shrink-0",
						at > 0 && next,
						win && win.size > 0 && !win.has(card) && "poker-dim"
					)}
					key={card}
				>
					<PlayingCard card={card} delay={delayOf(at)} small={small} />
				</li>
			))}
		</ul>
	);
}

const BACKS = ["first", "second"] as const;

/** The two closed cards of another player. */
export function CardBacks({ name }: { name: string }) {
	return (
		<span className="flex">
			{BACKS.map((id, at) => (
				<span
					aria-hidden="true"
					className={cn("blackjack-card blackjack-back", at > 0 && "-ml-4")}
					data-small=""
					key={id}
				/>
			))}
			<span className="sr-only">{name} has two closed cards</span>
		</span>
	);
}
