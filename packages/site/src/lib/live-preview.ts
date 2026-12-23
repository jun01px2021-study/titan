import { mapPageMentions, mayNamePages } from "@hype/contracts/page-mentions";

/**
 * Whether a draft has anything the rich editor cannot draw itself. Bold,
 * lists, links and pictures already look right while typing; the forum's
 * tags, embeds and emotes stay text in the editor, so the composers show a
 * small preview under it only then.
 */
const TOKENS: readonly RegExp[] = [
	// The forum's tags.
	/\[\/?(?:color|center|video|spoiler)\b/iu,
	// Thread and item embeds.
	/!(?:thread|item) \S/iu,
	// Mentioned items (#1429): their card is drawn by the server.
	/#\[[^\]\n]+\]\(\/(?:gifts|items?|market|shop|supply)[/?]/u,
	// Emotes (:name:).
	/:[A-Za-z0-9_]+:/u,
];

/** A page of the site (#1757), picked or as its address: it gets a card. */
function namesPage(text: string): boolean {
	let found = false;
	if (mayNamePages(text)) {
		mapPageMentions(text, () => {
			found = true;
			return null;
		});
	}
	return found;
}

export function wantsPreview(text: string): boolean {
	return TOKENS.some((pattern) => pattern.test(text)) || namesPage(text);
}
