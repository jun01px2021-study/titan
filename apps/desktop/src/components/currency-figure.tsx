import { splitCurrency } from "@hype/site/components/core/currency-words";

import { currencyArt } from "../lib/web-assets";

/** A currency's coin art before its amount, sized to the text around it. */
export function CurrencyFigure({
	currency,
	value,
}: {
	currency:
		| "battlepass-xp"
		| "credits"
		| "gems"
		| "luckycoins"
		| "tickets"
		| "xp";
	/** The amount as text; the label beside the figure names the currency. */
	value: string;
}) {
	const art = currencyArt(currency);
	return (
		<span className="inline-flex max-w-full items-center gap-[0.25em] align-top">
			{art ? (
				// biome-ignore lint/performance/noImgElement: a Vite app, no next/image; the bundled coin art
				<img
					alt=""
					className="size-[0.9em] shrink-0"
					height={24}
					src={art}
					width={24}
				/>
			) : null}
			<span className="truncate">{value}</span>
		</span>
	);
}

/**
 * A sentence with its amounts drawn as the coin art and the number, as the
 * website's `CurrencyText` does: the words stay for screen readers.
 */
export function CurrencyText({ children }: { children: string }) {
	let at = 0;
	return splitCurrency(children).map((part) => {
		if (typeof part === "string") {
			at += part.length;
			return part;
		}
		const key = at;
		at += part.words.length;
		return (
			<span key={key}>
				<span aria-hidden="true">
					<CurrencyFigure currency={part.currency} value={part.figure} />
				</span>
				<span className="sr-only">{part.words}</span>
			</span>
		);
	});
}
