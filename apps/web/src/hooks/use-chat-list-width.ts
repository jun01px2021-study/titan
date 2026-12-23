"use client";

import { useSyncExternalStore } from "react";

import { chatListCookie, chatListWidthIn } from "@/lib/chat-list-width";

/**
 * The channel list's width on the chat page, as the player dragged it (null:
 * the page's own width). A cookie, like the open rail (use-rail-kept-open.ts):
 * the page reads it on the server.
 */
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
	listeners.add(listener);
	return () => {
		listeners.delete(listener);
	};
}

const readWidth = () => chatListWidthIn(document.cookie);

export function setChatListWidth(width: number | null) {
	// biome-ignore lint/suspicious/noDocumentCookie: the Cookie Store API is not in every supported browser yet.
	document.cookie = chatListCookie(width);
	for (const listener of listeners) {
		listener();
	}
}

/** The saved width; `serverValue` is the page's cookie read. */
export function useChatListWidth(serverValue: number | null): number | null {
	return useSyncExternalStore(subscribe, readWidth, () => serverValue);
}
