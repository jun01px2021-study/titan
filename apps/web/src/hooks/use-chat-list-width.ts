"use client";

import { paneWidthStore } from "@/hooks/pane-width-store";
import { chatListWidth } from "@/lib/chat-list-width";

/** The channel list's width on the chat page, as the player dragged it. */
const store = paneWidthStore(chatListWidth);

export const setChatListWidth = store.set;
export const useChatListWidth = store.useWidth;
