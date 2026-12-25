"use client";

import { cn } from "@hype/ui/lib/utils";
import { createContext, type ReactNode, useContext } from "react";

import { CurrencyAmount } from "@/components/core/currency-amount";
import { formatNumber } from "@/lib/format";
import { practiceCoinWords } from "./words";

const Practice = createContext(false);

/** Around the practice table (#848): its coins are free and worth nothing. */
export function PracticeCoins({ children }: { children: ReactNode }) {
	return <Practice.Provider value={true}>{children}</Practice.Provider>;
}

export const useCoinName = (): string =>
	useContext(Practice) ? "practice coins" : "lucky coins";

/** An amount on the poker table; practice coins never wear a currency icon. */
export function Coins({
	amount,
	className,
}: {
	amount: number;
	className?: string;
}) {
	const practice = useContext(Practice);
	if (!practice) {
		return (
			<CurrencyAmount
				amount={amount}
				className={className}
				currency="luckycoins"
			/>
		);
	}
	const words = practiceCoinWords(amount);
	return (
		<span className={cn("tabular-nums", className)} title={words}>
			<span aria-hidden="true">{formatNumber(amount)}</span>
			<span className="sr-only">{words}</span>
		</span>
	);
}
