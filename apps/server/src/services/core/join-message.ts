// The Titan+ join message (issue #375): what a player may write, and what chat
// may show of it. The rules are those of a Join Message item (its length, the
// player's {name} in it, plain text without colour codes, nothing that reads
// like staff, the server or an advert), plus the blocked words of names and
// tags.
import { hasColourCodes } from "@hype/contracts/colour-codes";
import { DomainError } from "@hype/contracts/errors";
import {
	effectTextMessage,
	effectTextProblem,
} from "@hype/contracts/item-effect-functions";
import { itemEffectOf } from "@hype/contracts/item-effects";
import { normalizeItemText } from "@hype/contracts/item-text-rules";
import { PLUS_JOIN_MESSAGE_LENGTH } from "@hype/contracts/plus-chat-settings";
import { findBlockedWord } from "@hype/contracts/text-blocklist";

/** What is wrong with a message, in words for the player; null when it may be shown. */
function problemOf(text: string): string | null {
	const spec = itemEffectOf("Join Message");
	if (!spec) {
		return "Join messages are not available.";
	}
	const problem =
		text.length > PLUS_JOIN_MESSAGE_LENGTH
			? "too-long"
			: effectTextProblem(spec, text);
	if (problem) {
		return effectTextMessage(spec, problem);
	}
	if (hasColourCodes(text)) {
		return "Plain text only: no colour codes.";
	}
	return findBlockedWord(text)
		? "This text has a word that is not allowed. Choose other words."
		: null;
}

/** 400 INVALID_TEXT for a message chat may not show; an empty one clears it. */
export function assertJoinMessage(value: string): void {
	const text = normalizeItemText(value);
	const problem = text ? problemOf(text) : null;
	if (problem) {
		throw new DomainError(400, "INVALID_TEXT", problem, {
			keys: ["joinMessage"],
		});
	}
}

/**
 * A stored message as the game may show it: "" when there is none, or when a
 * word in it was blocked after it was saved.
 */
export function shownJoinMessage(stored: unknown): string {
	const text = typeof stored === "string" ? normalizeItemText(stored) : "";
	return text && !problemOf(text) ? text : "";
}
