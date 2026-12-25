// The correct answer of a quiz in the vote form (#394): which row of the
// options it is, and what the form sends. The API never tells the form which
// answer is stored, so without a pick that one stays.
import type { VoteBody } from "./types";

/** The picked row after a change of the list; null when it was removed. */
export function movedAnswer(
	before: readonly string[],
	after: readonly string[],
	picked: number | null
): number | null {
	if (picked === null || after.length >= before.length) {
		return picked;
	}
	const changed = after.findIndex((text, index) => text !== before[index]);
	const removed = changed === -1 ? after.length : changed;
	if (picked === removed) {
		return null;
	}
	return picked > removed ? picked - 1 : picked;
}

/**
 * The quiz part of the body. The API counts in the list it gets, which has no
 * empty rows. `reward` in cents, only for who may set it.
 */
export function quizBody(
	options: readonly string[],
	{ correct, on }: { correct: number | null; on: boolean },
	reward?: number
): Pick<VoteBody, "quiz"> {
	if (!on) {
		return { quiz: null };
	}
	const picked = correct !== null && Boolean(options[correct]?.trim());
	return {
		quiz: {
			...(picked
				? {
						correctOption: options
							.slice(0, correct)
							.filter((text) => text.trim()).length,
					}
				: {}),
			...(reward === undefined ? {} : { reward }),
		},
	};
}
