// What the text of a subtitle may hold (#1706): what fits one message on the
// screen and what the game's files can store. Pure and small, for both sides.
import {
	BALANCE_TEXT_BREAKS_MAX,
	BALANCE_TEXT_MAX,
	type BalanceAttribute,
	LINE_TEXT,
} from "./lists";

const encoder = new TextEncoder();
const LINE_END = /[ \t]*\r?\n/gu;
/** The game's files end a text at a quote, and its chat reads {red} as a colour. */
const RESERVED = /["\\{}]/u;
/** Tabs, characters without a picture and ones that turn the text around. */
const INVISIBLE = /[^\P{C}\n]/u;

/** Letters with accents count as two, an emoji as four. */
export const textBytes = (text: string): number => encoder.encode(text).length;

/** The text as it is saved: no spaces at the end of a line. */
export const tidyText = (text: string): string =>
	`${text}\n`.replaceAll(LINE_END, "\n").trim();

/** What is wrong with a text; null when it may be used. */
export function textProblem(value: string): string | null {
	const text = tidyText(value);
	if (text === "") {
		return "The line needs some text";
	}
	if (RESERVED.test(text)) {
		return "The text cannot have \" \\ { or } in it. Use ' for quotes";
	}
	if (INVISIBLE.test(text)) {
		return "The text has a character in it that the game cannot show";
	}
	const bytes = textBytes(text);
	if (bytes > BALANCE_TEXT_MAX) {
		return `The text is ${bytes - BALANCE_TEXT_MAX} characters too long`;
	}
	return text.split("\n").length - 1 > BALANCE_TEXT_BREAKS_MAX
		? `The text can have ${BALANCE_TEXT_BREAKS_MAX + 1} rows at most`
		: null;
}

/** The same for a whole entry: it has its text and nothing else. */
export function lineProblems(
	attributes: readonly BalanceAttribute[]
): string[] {
	const [first, ...others] = attributes;
	return first?.name === LINE_TEXT && others.length === 0
		? [textProblem(first.value) ?? []].flat()
		: ["A subtitle has one text and nothing else"];
}
