import { fullCents, fullNumber } from "@hype/contracts/number-format";
import { cn } from "@hype/ui/lib/utils";

import { type Currency, CurrencyIcon } from "@/components/core/currency-icon";
import { Credits, Num } from "@/components/core/num";

/** The currency's name, one and many, for the tooltip and screen readers. */
const NAMES: Record<Currency, readonly [string, string]> = {
	"battlepass-xp": ["Battle Pass XP", "Battle Pass XP"],
	credits: ["credits", "credits"],
	gems: ["gem", "gems"],
	luckycoins: ["lucky coin", "lucky coins"],
	xp: ["XP", "XP"],
};

/** "3,000 gems", "1 lucky coin", "$4.50 credits": the amount in words. */
export function currencyWords(currency: Currency, amount: number): string {
	const [one, many] = NAMES[currency];
	const figure =
		currency === "credits" ? fullCents(amount) : fullNumber(amount);
	return `${figure} ${Math.abs(amount) === 1 ? one : many}`;
}

/**
 * One currency amount the same way everywhere: the currency icon and the
 * number ([gem] 3,000), never "3,000 gems" as text. The name is in the
 * tooltip and read out to screen readers. Credits take integer cents and show
 * as dollars. The icon is 1em by default, so it follows the text size; pass
 * `iconClassName` to size it on its own.
 */
export function CurrencyAmount({
	amount,
	className,
	currency,
	iconClassName,
	sign,
}: {
	amount: number;
	className?: string;
	currency: Currency;
	iconClassName?: string;
	/** "+" or "-" before the number (rewards, ledger lines). */
	sign?: "+" | "-";
}) {
	const words = currencyWords(currency, amount);
	return (
		<span
			className={cn(
				"inline-flex items-center gap-[0.3em] whitespace-nowrap align-middle tabular-nums",
				className
			)}
			title={sign ? `${sign}${words}` : words}
		>
			<CurrencyIcon
				className={cn("size-[1em] scale-110", iconClassName)}
				currency={currency}
			/>
			<span aria-hidden="true">
				{sign}
				{currency === "credits" ? (
					<Credits cents={amount} />
				) : (
					<Num value={amount} />
				)}
			</span>
			<span className="sr-only">
				{sign}
				{words}
			</span>
		</span>
	);
}
