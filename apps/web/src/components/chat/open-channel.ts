"use client";

import { isValidChannel } from "@hype/contracts/chat-limits";
import { usePathname, useSearchParams } from "next/navigation";
import { useState } from "react";

import { chatHref } from "@/components/chat/channel-identity";

/**
 * The channel the address opens (`/chat?channel=`), so a reload, a shared
 * link, Back and Forward all show the same one. A post opened over the chat
 * has its own address: the channel under it stays the last one.
 */
export function useOpenChannel(): string | null {
	const onChat = usePathname() === "/chat";
	const picked = useSearchParams().get("channel");
	const now = onChat && picked && isValidChannel(picked) ? picked : null;
	const [last, setLast] = useState(now);
	if (onChat && last !== now) {
		setLast(now);
	}
	return onChat ? now : last;
}

/** Opens a channel on the chat page, or its list with `null`, without a server trip. */
export function openChannel(channelId: string | null) {
	window.history.pushState(null, "", chatHref(channelId));
}
