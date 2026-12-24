import type { DailyQuote } from "@hype/contracts/daily-quotes";

/** The TF2 quote of the UTC day (#195), the same as in the in-game Today menu. */
export function QuoteOfTheDay({ quote }: { quote: DailyQuote }) {
	return (
		<figure className="mb-4 text-sm">
			<blockquote className="break-words">“{quote.text}”</blockquote>
			<figcaption className="text-muted-foreground text-xs">
				{quote.speaker}, quote of the day
			</figcaption>
		</figure>
	);
}
