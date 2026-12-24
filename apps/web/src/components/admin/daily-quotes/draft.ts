// What the quote form holds while staff type (titantf/titan#195), and how it
// becomes the body the API takes.
import {
	type DailyQuoteInput,
	dailyQuoteInputSchema,
	type StaffDailyQuote,
} from "@hype/contracts/daily-quotes";

/** The form of a new quote, or of `quote` when staff change one. */
export const quoteDraftOf = (quote?: StaffDailyQuote): DailyQuoteInput => ({
	enabled: quote?.enabled ?? true,
	speaker: quote?.speaker ?? "",
	text: quote?.text ?? "",
});

/** What is wrong with each text, or null: the API's own check. */
export function quoteDraftErrors(
	draft: DailyQuoteInput
): Record<"speaker" | "text", string | null> {
	const { shape } = dailyQuoteInputSchema;
	const mistake = (field: "speaker" | "text") =>
		shape[field].safeParse(draft[field]).error?.issues[0]?.message ?? null;
	return { speaker: mistake("speaker"), text: mistake("text") };
}

/** The body to send. */
export const quoteInputOf = (draft: DailyQuoteInput): DailyQuoteInput => ({
	enabled: draft.enabled,
	speaker: draft.speaker.trim(),
	text: draft.text.trim(),
});
