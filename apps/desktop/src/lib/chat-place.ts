// Which private chat the Chat page has open (#2034). The address names it as
// titan.tf does, `chat/messages/<steamId>`, `chat/messages/guild` or
// `chat/messages/group/<id>`, so a notice or a link leads to the same chat.

export type ChatPlace =
	| { id: string; kind: "group" }
	| { kind: "guild" }
	| { kind: "player"; steamId: string };

const MESSAGES = "messages";
const STEAM_ID = /^\d{17}$/u;
const GROUP_ID = /^[a-f0-9]{24}$/u;
const AFTER_PATH = /[?#].*$/su;
const END_SLASH = /\/$/u;

/** The chat behind the address's part after `chat/`; null for none. */
export function chatPlaceOf(item: string | null): ChatPlace | null {
	const [head, kind = "", id = "", ...more] = (item ?? "").split("/");
	if (head !== MESSAGES || more.length > 0) {
		return null;
	}
	if (kind === "group") {
		return GROUP_ID.test(id) ? { id, kind } : null;
	}
	if (id) {
		return null;
	}
	if (kind === "guild") {
		return { kind };
	}
	return STEAM_ID.test(kind) ? { kind: "player", steamId: kind } : null;
}

/** The launcher's address of a titan.tf page that Chat shows; null for the rest. */
export function chatHashOf(path: string): string | null {
	const page = path.replace(AFTER_PATH, "").replace(END_SLASH, "");
	if (page === `/${MESSAGES}`) {
		return "chat";
	}
	const item = page.slice(1);
	return page.startsWith("/") && chatPlaceOf(item) ? `chat/${item}` : null;
}
