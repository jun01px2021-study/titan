// The form of one figure from an ad network's or sponsor's report
// (titantf/titan#953): what is typed, its mistakes and what is sent. An empty
// box is "not known" and never 0.
import {
	AD_CURRENCIES,
	AD_FIGURE_LIMITS,
	type AdCurrency,
	type AdFigure,
	type AdFigureInput,
	type AdFigureSource,
	adFigureInputSchema,
	adPlaceFits,
	isAdDay,
} from "@hype/contracts/ad-earnings";

export interface FigureDraft {
	currency: AdCurrency;
	day: string;
	/** As typed: "12.34". */
	money: string;
	opened: string;
	payer: string;
	place: string;
	shown: string;
	source: AdFigureSource;
}

const DAY_MS = 86_400_000;
const MONEY = /^(\d{1,9})(?:[.,](\d{1,2}))?$/;
const COUNT = /^(?:\d{1,12}|\d{1,3}(?:,\d{3})+)$/;

/** The UTC day of a moment, `YYYY-MM-DD`. */
export const utcDay = (at: Date) => at.toISOString().slice(0, 10);

/** Cents of "12.34"; null when empty, undefined when it is no amount. */
export function parseMoney(text: string): number | null | undefined {
	const typed = text.trim();
	if (!typed) {
		return null;
	}
	const [, whole, part = ""] = MONEY.exec(typed) ?? [];
	if (whole === undefined) {
		return undefined;
	}
	const cents = Number(whole) * 100 + Number(part.padEnd(2, "0"));
	return cents <= AD_FIGURE_LIMITS.cents ? cents : undefined;
}

/** "1,234" or "1234"; null when empty, undefined when it is no count. */
export function parseCount(text: string): number | null | undefined {
	const typed = text.trim();
	if (!typed) {
		return null;
	}
	const count = COUNT.test(typed)
		? Number(typed.replaceAll(",", ""))
		: Number.NaN;
	return count <= AD_FIGURE_LIMITS.count ? count : undefined;
}

const isCurrency = (code: string): code is AdCurrency =>
	(AD_CURRENCIES as readonly string[]).includes(code);

const typedCount = (count: number | null) =>
	count === null ? "" : String(count);

/** A figure to change, or an empty form for yesterday: today is not over. */
export function figureDraftOf(
	figure?: AdFigure,
	now = new Date()
): FigureDraft {
	if (!figure) {
		return {
			currency: AD_CURRENCIES[0],
			day: utcDay(new Date(now.getTime() - DAY_MS)),
			money: "",
			opened: "",
			payer: "",
			place: "web",
			shown: "",
			source: "slot",
		};
	}
	return {
		currency: isCurrency(figure.currency) ? figure.currency : AD_CURRENCIES[0],
		day: figure.day,
		money: figure.cents === null ? "" : (figure.cents / 100).toFixed(2),
		opened: typedCount(figure.opened),
		payer: figure.payer,
		place: figure.place,
		shown: typedCount(figure.shown),
		source: figure.source,
	};
}

const HOME: Record<AdFigureSource, string> = {
	line: "game",
	message: "web",
	slot: "web",
};

/** Another source keeps the place when it runs there. */
export const withSource = (
	draft: FigureDraft,
	source: AdFigureSource
): FigureDraft => ({
	...draft,
	place: adPlaceFits(source, draft.place) ? draft.place : HOME[source],
	source,
});

export type FigureErrors = Partial<
	Record<"day" | "money" | "opened" | "payer" | "shown", string>
>;

const BAD_COUNT = "Use a whole number, such as 1234.";

function dayError(day: string, now: Date): string | undefined {
	if (!isAdDay(day)) {
		return "Choose a day.";
	}
	return day > utcDay(now) ? "This day has not come yet." : undefined;
}

function moneyError(draft: FigureDraft): string | undefined {
	const cents = parseMoney(draft.money);
	if (cents === undefined) {
		return "Use an amount such as 12.34.";
	}
	if (cents !== null) {
		return undefined;
	}
	if (draft.source !== "slot") {
		return "Fill in what was earned.";
	}
	return draft.shown.trim() || draft.opened.trim()
		? undefined
		: "Fill in at least one number.";
}

/** What is wrong with the form, by field. */
export function figureErrors(
	draft: FigureDraft,
	now = new Date()
): FigureErrors {
	const slot = draft.source === "slot";
	const countError = (text: string) =>
		slot && parseCount(text) === undefined ? BAD_COUNT : undefined;
	return {
		day: dayError(draft.day, now),
		money: moneyError(draft),
		opened: countError(draft.opened),
		payer: draft.payer.trim() ? undefined : "Fill in who paid.",
		shown: countError(draft.shown),
	};
}

/** What to send, or null while the form has a mistake. */
export function figureInputOf(draft: FigureDraft): AdFigureInput | null {
	const slot = draft.source === "slot";
	const parsed = adFigureInputSchema.safeParse({
		cents: parseMoney(draft.money),
		currency: draft.currency,
		day: draft.day,
		// We count sponsor lines ourselves.
		opened: slot ? parseCount(draft.opened) : null,
		payer: draft.payer,
		place: draft.place,
		shown: slot ? parseCount(draft.shown) : null,
		source: draft.source,
	});
	return parsed.success ? parsed.data : null;
}
