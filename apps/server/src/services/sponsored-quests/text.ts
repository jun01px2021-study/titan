// The text of a sponsored quest. Players read it in game and on the site, so a
// link or a blocked word is refused, not quietly removed: the sponsor sees
// what is wrong and staff review exactly what was sent.
import { findBlockedWord } from "@hype/contracts/text-blocklist";

import { plainContractText } from "../player-contracts/text";
import { questInvalid } from "./errors";

const LINK =
	/\b(?:https?:\/\/|www\.)\S|\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|net|org|gg|io|tf|tv|xyz|ru|me|co|info|biz|link|ly|be|uk|de)\b/i;

/** The sponsor's text, cleaned. Empty stays empty: the objective's words are used. */
export function cleanQuestText(input: string): string {
	if (LINK.test(input)) {
		throw questInvalid(
			"The text cannot have a link in it. Players can open your page from your name.",
			"description"
		);
	}
	const text = plainContractText(input);
	if (findBlockedWord(text)) {
		throw questInvalid(
			"The text has a word that is not allowed.",
			"description"
		);
	}
	return text;
}
