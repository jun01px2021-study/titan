// How wide the player dragged the channel list on the chat page
// (lib/pane-width-cookie.ts); the hook is hooks/use-chat-list-width.ts.
import { CHAT_LIST_LIMITS } from "@hype/ui/lib/resize";

import { paneWidthCookie } from "@/lib/pane-width-cookie";

export const CHAT_LIST_COOKIE = "titan-chat-list";

export const chatListWidth = paneWidthCookie(
	CHAT_LIST_COOKIE,
	CHAT_LIST_LIMITS
);

/** The width in a cookie value, or null for the page's own width. */
export const parseChatListWidth = chatListWidth.parse;

/** The width in `document.cookie`. */
export const chatListWidthIn = chatListWidth.widthIn;

/** What to write to `document.cookie`; the default width is no cookie at all. */
export const chatListCookie = chatListWidth.write;
