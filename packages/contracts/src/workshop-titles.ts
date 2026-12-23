/**
 * The two title kinds of the Item Designer (#1630): a Title next to its
 * owner's name and a Building Title above their buildings. A title item is
 * named "Title: <words>" and its `function` is its colour: "RRGGBB", or for
 * a Title also a moving or pulsing gradient ("sweep 7 RRGGBB RRGGBB", see
 * `./title-gradient`). The designer checks here while the player types and
 * the server checks again when the submission is saved.
 */
import {
	PLAIN_TEXT_MESSAGES,
	type PlainTextProblem,
	plainTextProblem,
} from "./item-text-rules";
import { formatTitleGradient, parseTitleGradient } from "./title-gradient";
import type { DesignerKind } from "./workshop-designer-kinds";
import { textKindColor } from "./workshop-text";

/** Why `words` cannot be a title of this kind, or null when they are fine. */
export const titleProblem = (
	kind: DesignerKind,
	words: string
): PlainTextProblem | null =>
	kind.title
		? plainTextProblem(words, { maxLength: kind.title.maxLength })
		: null;

/** The problem in plain words, for the designer and the API error. */
export const titleProblemText = (
	kind: DesignerKind,
	problem: PlainTextProblem
): string =>
	problem === "too-long"
		? `Use at most ${kind.title?.maxLength ?? 0} characters.`
		: PLAIN_TEXT_MESSAGES[problem];

/** The store item's name: "Title: Rocket Man". */
export const titleItemName = (kind: DesignerKind, words: string): string =>
	`${kind.title?.prefix ?? ""}${words}`;

export type TitleLook =
	| { color: string; gradient: string; problem: null }
	| { problem: "dark" }
	| { problem: "missing" };

/**
 * The colour part of a title as a design keeps it: one colour (6 lower-case
 * hex digits) or, on a kind that takes one, a gradient spec with every colour
 * readable. `color` is then the gradient's first colour.
 */
export function titleLook(
	kind: DesignerKind,
	input: { color?: string; gradient?: string }
): TitleLook {
	if (input.gradient) {
		const gradient = kind.title?.gradient
			? parseTitleGradient(input.gradient)
			: null;
		if (!gradient) {
			return { problem: "missing" };
		}
		const stops = gradient.stops.map((stop) => textKindColor(stop));
		return stops.every((stop) => stop !== null)
			? {
					color: stops[0] ?? "",
					gradient: formatTitleGradient(gradient),
					problem: null,
				}
			: { problem: "dark" };
	}
	if (!input.color) {
		return { problem: "missing" };
	}
	const color = textKindColor(input.color);
	return color ? { color, gradient: "", problem: null } : { problem: "dark" };
}
