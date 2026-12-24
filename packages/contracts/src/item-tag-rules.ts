// Which texts a Naming Tag and a Description Tag take (#1358). On its own, so a
// page that only shows such a text (./item-tags) does not load the word lists.
// No zod: the form of the website reads it too.
import { hasColourCodes } from "./colour-codes";
import { ITEM_TAGS, type ItemTagKind } from "./item-tags";
import {
	normalizeItemText,
	PLAIN_TEXT_MESSAGES,
	plainTextProblem,
} from "./item-text-rules";
import { findBlockedWord } from "./text-blocklist";

/**
 * What is wrong with a text for this tag, in words for the player, or null when
 * it may be used. The rules of every other player text: plain characters, no
 * imitation of staff or the server, no adverts, no blocked words.
 */
export function itemTagProblem(
	kind: ItemTagKind,
	value: string
): string | null {
	const text = normalizeItemText(value);
	const { maxLength } = ITEM_TAGS[kind];
	const problem = plainTextProblem(text, { maxLength });
	if (problem === "too-long") {
		return `Use up to ${maxLength} characters.`;
	}
	if (problem) {
		return PLAIN_TEXT_MESSAGES[problem];
	}
	if (hasColourCodes(text)) {
		return "Plain text only: no colour codes.";
	}
	return findBlockedWord(text)
		? "This text has a word that is not allowed. Choose other words."
		: null;
}
