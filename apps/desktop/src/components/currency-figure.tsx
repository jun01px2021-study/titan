import { currencyArt } from "../lib/web-assets";

/** A currency's coin art before its amount, sized to the text around it. */
export function CurrencyFigure({
	currency,
	value,
}: {
	currency: "credits" | "gems" | "luckycoins";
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
