// How wide the player dragged the channel list on the chat page: one cookie,
// so the server's first HTML already has the width and the page does not jump
// after load. Pure; the hook is hooks/use-chat-list-width.ts.
import { CHAT_LIST_LIMITS, parsePaneWidth } from "@hype/ui/lib/resize";

import { NAV_COOKIE_MAX_AGE } from "@/lib/nav-layout";

export const CHAT_LIST_COOKIE = "titan-chat-list";

/** The width in a cookie value, or null for the page's own width. */
export const parseChatListWidth = (value: string | undefined): number | null =>
	parsePaneWidth(value, CHAT_LIST_LIMITS);

/** The width in `document.cookie`. */
export function chatListWidthIn(cookies: string): number | null {
	const start = `${CHAT_LIST_COOKIE}=`;
	const pair = cookies
		.split(";")
		.map((part) => part.trim())
		.find((part) => part.startsWith(start));
	return parseChatListWidth(pair?.slice(start.length));
}

/** What to write to `document.cookie`; the default width is no cookie at all. */
export const chatListCookie = (width: number | null): string =>
	`${CHAT_LIST_COOKIE}=${width ?? ""}; path=/; max-age=${width === null ? 0 : NAV_COOKIE_MAX_AGE}; samesite=lax`;
