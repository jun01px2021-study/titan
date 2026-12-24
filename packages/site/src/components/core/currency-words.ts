import { fullCents, fullNumber } from "@hype/contracts/number-format";

import type { Currency } from "@/components/core/currency-icon";

/** The currency's name, one and many, for tooltips, screen readers and text. */
const NAMES: Record<Currency, readonly [string, string]> = {
	"battlepass-xp": ["Battle Pass XP", "Battle Pass XP"],
	bluegems: ["blue gem", "blue gems"],
	credits: ["credits", "credits"],
	gems: ["gem", "gems"],
	greengems: ["green gem", "green gems"],
	luckycoins: ["lucky coin", "lucky coins"],
	redgems: ["red gem", "red gems"],
	// "ticket" alone is a support, voting or lottery ticket.
	tickets: ["reward ticket", "reward tickets"],
	xp: ["XP", "XP"],
	yellowgems: ["yellow gem", "yellow gems"],
};

/**
 * "3,000 gems", "1 lucky coin", "$4.50 credits": the amount in words, for
 * where no icon can stand: a page title, a label for screen readers, chat.
 * Toasts and confirm dialogs take it too and draw the icon themselves. On
 * the page an amount is a `CurrencyAmount`, a sentence a `CurrencyText`.
 */
export function currencyWords(currency: Currency, amount: number): string {
	const [one, many] = NAMES[currency];
	const figure =
		currency === "credits" ? fullCents(amount) : fullNumber(amount);
	return `${figure} ${Math.abs(amount) === 1 ? one : many}`;
}

const NO_CENTS = /\.00$/;

/** Credits as shown beside their icon: a whole amount drops its ".00". */
export const shortCredits = (figure: string): string =>
	figure.replace(NO_CENTS, "");

const BY_WORD: Record<string, Currency> = {
	"battle pass xp": "battlepass-xp",
	credit: "credits",
	credits: "credits",
	gem: "gems",
	gems: "gems",
	"lucky coin": "luckycoins",
	"lucky coins": "luckycoins",
	"reward ticket": "tickets",
	"reward tickets": "tickets",
	xp: "xp",
};

/** "+3,000 gems", "$4.50 credits", "12.3K XP". */
const AMOUNT =
	/([+-]?\$?\d[\d,]*(?:\.\d+)?[KMBT]?) (battle pass XP|lucky coins?|reward tickets?|credits?|gems?|XP)(?![\w-])/gi;
/** The number goes on to the left ("N×10 gems"), so it is no amount. */
const GOES_ON = /[\w×.,$#/-]$/;

export interface CurrencyPart {
	currency: Currency;
	/** The number without a whole amount's ".00": "+3,000", "$4.50", "$5". */
	figure: string;
	/** Both, for the tooltip and screen readers: "+3,000 gems". */
	words: string;
}

/**
 * A text cut at its currency amounts: "Bought for 3,000 gems." is "Bought
 * for ", the amount and ".". Credits count only as dollars: "600 credits" is
 * the money of a Mann vs. Machine mission.
 */
export function splitCurrency(text: string): (CurrencyPart | string)[] {
	const parts: (CurrencyPart | string)[] = [];
	let from = 0;
	for (const match of text.matchAll(AMOUNT)) {
		const [words, figure = "", word = ""] = match;
		const currency = BY_WORD[word.toLowerCase()];
		const dollars = figure.includes("$");
		if (
			!currency ||
			dollars !== (currency === "credits") ||
			GOES_ON.test(text.slice(0, match.index))
		) {
			continue;
		}
		if (match.index > from) {
			parts.push(text.slice(from, match.index));
		}
		parts.push({ currency, figure: shortCredits(figure), words });
		from = match.index + words.length;
	}
	if (from < text.length) {
		parts.push(text.slice(from));
	}
	return parts;
}
