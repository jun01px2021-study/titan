// The tax on credits and gems in a player trade (#147). No zod here: the
// website and the app count with the same functions as the server.

/** Percent until staff set one. 0 is no tax. */
export const TRADE_TAX_DEFAULT = 0;
/** The highest percent staff can set. */
export const TRADE_TAX_MAX = 50;

/** Credits (cents) and gems on one side of a trade. */
export interface TradeAmounts {
	credits: number;
	gems: number;
}

/** The tax on one amount, rounded down: a part of a cent or gem is never taken. */
export const tradeTax = (amount: number, percent: number): number =>
	Math.floor((amount * percent) / 100);

/** The tax on what one side gives, per currency. */
export const tradeTaxOf = (
	{ credits, gems }: TradeAmounts,
	percent = 0
): TradeAmounts => ({
	credits: tradeTax(credits, percent),
	gems: tradeTax(gems, percent),
});

/** One side as the other player receives it: its credits and gems minus the tax. */
export function afterTradeTax<T extends TradeAmounts>(side: T, percent = 0): T {
	const tax = tradeTaxOf(side, percent);
	return {
		...side,
		credits: side.credits - tax.credits,
		gems: side.gems - tax.gems,
	};
}
