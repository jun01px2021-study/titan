// The chat page's channel list, as wide as the player dragged it (#1455):
// saved on this computer, like the sidebar's width (sidebar-width.ts). The
// limits are the website's (@hype/ui/lib/resize).
import { CHAT_LIST_LIMITS, parsePaneWidth } from "@hype/ui/lib/resize";

const STORAGE_KEY = "chat-list-width";

/** The saved width, or null for the page's own width. */
export function readChatListWidth(
	storage: () => Pick<Storage, "getItem">
): number | null {
	try {
		return parsePaneWidth(storage().getItem(STORAGE_KEY), CHAT_LIST_LIMITS);
	} catch {
		return null;
	}
}

/** Saves the width; the page's own width is stored as no value at all. */
export function writeChatListWidth(
	storage: () => Pick<Storage, "removeItem" | "setItem">,
	width: number | null
): void {
	try {
		if (width === null) {
			storage().removeItem(STORAGE_KEY);
		} else {
			storage().setItem(STORAGE_KEY, String(width));
		}
	} catch {
		// Storage unavailable: the width lasts for this visit to the page only.
	}
}
