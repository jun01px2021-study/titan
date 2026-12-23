/**
 * @mentions (#770): how a mention is written, read and typed, shared by the
 * server (render, notify) and every text box on the site (the @ picker).
 *
 * A player picked from the @ picker is stored by account as
 * `@[Name](/u/<SteamID64>)`. It is a Markdown link to the profile, so any
 * reader shows a working link. The name in it is only what the player was
 * called when it was written: pages show the player's current name, so a
 * mention still works after a name change, and any name works (spaces,
 * symbols, other alphabets).
 *
 * Older text and typed handles stay mentions too: `@username`,
 * `@<legacy id>` and `@<SteamID64>`.
 */

import { plainItemMentions } from "./item-mentions";
import { plainPageMentions } from "./page-mentions";

/** Players one post, comment or message can notify. */
export const MENTION_MAX = 10;

/** Longest search the picker sends while a name is typed after `@`. */
export const MENTION_QUERY_MAX = 32;

/** Longest name kept in a stored mention. */
const NAME_MAX = 64;

const STEAM_ID_RE = /^7656\d{13}$/u;

/** Inline and fenced code: mentions there are text. */
const CODE_SPLIT_RE = /(```[\s\S]*?```|`[^`\n]*`)/u;

/**
 * A stored mention (groups 1, 2) or a typed handle (groups 3, 4). A handle
 * starts a word: not inside a word, an address, a link label or code.
 */
const MENTION_RE =
	/@\[((?:\\.|[^\\\]\n]){1,160})\]\(\/u\/(7656\d{13})\)|(^|[^A-Za-z0-9_/[`\\])@([A-Za-z0-9_]{1,32})(?![A-Za-z0-9_])/gu;

/** Characters a name escapes inside the link label. */
const LABEL_ESCAPE_RE = /[\\[\]*_`~<>|]/gu;
const LABEL_UNESCAPE_RE = /\\(.)/gu;
const CONTROL_RE = /[\p{Cc}\p{Cf}]+/gu;
const SPACES_RE = /\s+/gu;

/** One mention in a text. */
export type Mention =
	| {
			kind: "account";
			/** The name it was written with (pages show the current one). */
			name: string;
			steamId: string;
	  }
	| {
			/** `@username`, `@<legacy id>` or `@<SteamID64>`, as typed. */
			handle: string;
			kind: "handle";
	  };

export const isSteamId64 = (value: string): boolean => STEAM_ID_RE.test(value);

/** One key per player for an account, per spelling for a handle. */
export const mentionKey = (mention: Mention): string =>
	mention.kind === "account"
		? mention.steamId
		: `@${mention.handle.toLowerCase()}`;

/** A name as one plain line, short enough for a mention. */
export function mentionName(name: string): string {
	return name
		.replace(CONTROL_RE, "")
		.replace(SPACES_RE, " ")
		.trim()
		.slice(0, NAME_MAX);
}

/** The stored mention of a player: `@[Name](/u/<SteamID64>)`. */
export function mentionToken(name: string, steamId: string): string {
	const label = mentionName(name) || steamId;
	return `@[${label.replace(LABEL_ESCAPE_RE, "\\$&")}](/u/${steamId})`;
}

/**
 * Rewrites every mention outside code. `replace` returns the new text of the
 * mention, or null to keep it as written.
 */
export function mapMentions(
	text: string,
	replace: (mention: Mention, written: string) => string | null
): string {
	return text
		.split(CODE_SPLIT_RE)
		.map((part, index) =>
			index % 2 === 1
				? part
				: part.replace(
						MENTION_RE,
						(
							all: string,
							label: string | undefined,
							steamId: string | undefined,
							lead: string | undefined,
							handle: string | undefined
						) => {
							if (label !== undefined && steamId) {
								const name = label.replace(LABEL_UNESCAPE_RE, "$1");
								return replace({ kind: "account", name, steamId }, all) ?? all;
							}
							if (handle) {
								const written = `@${handle}`;
								const next = replace({ handle, kind: "handle" }, written);
								return next === null ? all : `${lead ?? ""}${next}`;
							}
							return all;
						}
					)
		)
		.join("");
}

/** The players a text mentions, each once, in order, at most `max`. */
export function readMentions(text: string, max = MENTION_MAX): Mention[] {
	const found = new Map<string, Mention>();
	mapMentions(text, (mention) => {
		const key = mentionKey(mention);
		if (found.size < max && !found.has(key)) {
			found.set(key, mention);
		}
		return null;
	});
	return [...found.values()];
}

/**
 * The text with each stored mention as `@Name`, each item (#1429) as its name
 * and each page (#1757) as its kind: for places that show plain text (a
 * notification line, a game server's chat).
 */
export const plainMentions = (text: string): string =>
	mapMentions(plainItemMentions(plainPageMentions(text)), (mention) =>
		mention.kind === "account" ? `@${mention.name}` : null
	);

/* ------------------------------ the @ picker ------------------------------ */

/** The `@query` typed just before the caret: what the picker searches for. */
export interface MentionQuery {
	/** Just after the query (the caret). */
	end: number;
	/** What follows `@`, maybe empty: the picker then asks for a name. */
	query: string;
	/** Where the `@` is. */
	start: number;
}

/** A character an `@` cannot follow to start a mention (a word, an address). */
const WORD_BEFORE_RE = /[\p{L}\p{N}_/`\\[]/u;
/** What ends a name being typed: a new line, another mention, a link. */
const QUERY_STOP_RE = /[\n@[\]()`]/u;

/**
 * The mention being typed at `caret`, if any. A name may have spaces, so the
 * query runs from the `@` to the caret; two spaces in a row end it.
 */
export function mentionQueryAt(
	text: string,
	caret: number
): MentionQuery | null {
	const before = text.slice(0, caret);
	const start = before.lastIndexOf("@");
	if (start < 0) {
		return null;
	}
	const lead = before.slice(0, start).slice(-1);
	if (lead && WORD_BEFORE_RE.test(lead)) {
		return null;
	}
	const query = before.slice(start + 1);
	if (
		query.length > MENTION_QUERY_MAX ||
		QUERY_STOP_RE.test(query) ||
		query.startsWith(" ") ||
		query.includes("  ")
	) {
		return null;
	}
	return { end: caret, query, start };
}

/**
 * What a phone keyboard has typed so far, as the picker may use it: nothing
 * while a word is being composed (#911). The picker searches and inserts only
 * after the word ends (compositionend).
 */
export const settledMentionQuery = (
	composing: boolean,
	text: string,
	caret: number
): MentionQuery | null => (composing ? null : mentionQueryAt(text, caret));

/**
 * Puts a picked player's mention in place of the typed `@query` (never next
 * to it), with a space after it, and says where the caret goes.
 */
export function replaceMentionQuery(
	text: string,
	at: Pick<MentionQuery, "end" | "start">,
	token: string
): { caret: number; text: string } {
	const head = `${text.slice(0, at.start)}${token} `;
	const after = text.slice(at.end);
	return {
		caret: head.length,
		text: `${head}${after.startsWith(" ") ? after.slice(1) : after}`,
	};
}

/** Arrow keys over the list: wraps at both ends. */
export function stepPick(index: number, count: number, delta: number): number {
	if (count <= 0) {
		return 0;
	}
	return (((index + delta) % count) + count) % count;
}

/** The search for a typed query: trimmed, or null when nothing to search. */
export function mentionSearchTerm(query: string): string | null {
	const term = query.trim();
	return term ? term : null;
}
