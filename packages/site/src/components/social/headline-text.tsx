import { CurrencyText } from "@/components/core/currency-amount";

/**
 * The kinds whose "$" is credits: pots, casino wins and bundles. In the other
 * kinds a "$" is a player's own words, such as the name of a giveaway.
 */
const IN_CREDITS: ReadonlySet<string> = new Set([
	"coinflip_win",
	"jackpot_win",
	"lottery_contribution",
	"lottery_status",
	"lottery_winner",
	"mystery_box",
	"safe_status",
	"safe_unlocked",
]);

/**
 * "$640" where the server's sentence has its amount, and not in a name: after
 * "Pot", "won the" and so on, and before "jackpot", "from", a "·" or the end.
 */
const DOLLARS =
	/(^|\b(?:Bonus|Pot|bonus of|for|has|won|won a|won the|worth) )(\$\d[\d,]*(?:\.\d+)?)(?= ·| (?:coinflip|from|jackpot|to|won)\b|!?$)/g;

/** The sentence with "credits" behind its amounts, as `CurrencyText` reads it. */
export const headlineWords = (kind: string, text: string): string =>
	IN_CREDITS.has(kind) ? text.replace(DOLLARS, "$1$2 credits") : text;

/** A line of a system post, its amounts as the currency's icon and number. */
export function HeadlineText({
	children,
	kind,
}: {
	children: string;
	kind: string;
}) {
	return <CurrencyText>{headlineWords(kind, children)}</CurrencyText>;
}
