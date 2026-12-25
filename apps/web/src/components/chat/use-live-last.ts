"use client";

import { GLOBAL_CHANNEL } from "@hype/contracts/chat-limits";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
	type LiveLasts,
	NO_LASTS,
	withMessage,
	withoutMessage,
	withoutPlayers,
} from "./channel-last";
import { type ChatStreamHandlers, useChatStream } from "./use-chat-stream";

/** Several reasons to read the list again at once make one read. */
const REFRESH_WAIT_MS = 300;
const NO_EMOTES: Record<string, string> = {};
const ignore = () => undefined;

/**
 * The newest message of every channel while the list shows (`enabled`), from
 * the list's own stream: a line changes the moment somebody writes. What only
 * the server can tell, the message before a deleted one or a blocked player's,
 * is read again with the list.
 *
 * Kept beside the list's query, not written into it: each write there starts
 * its refresh interval over, and a busy chat would never refresh the maps and
 * player counts.
 */
export function useLiveLast(enabled: boolean): {
	emotes: Record<string, string>;
	lasts: LiveLasts;
} {
	const client = useQueryClient();
	const [lasts, setLasts] = useState(NO_LASTS);
	const [emotes, setEmotes] = useState(NO_EMOTES);
	const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

	const refresh = useCallback(() => {
		clearTimeout(timer.current);
		timer.current = setTimeout(() => {
			client
				.invalidateQueries({ queryKey: ["chat", "channels"] })
				.catch(ignore);
		}, REFRESH_WAIT_MS);
	}, [client]);
	useEffect(() => () => clearTimeout(timer.current), []);

	const handlers = useMemo<ChatStreamHandlers>(
		() => ({
			onBlocks: ({ hidden }) => {
				setLasts((prev) => withoutPlayers(prev, hidden));
				refresh();
			},
			onDelete: ({ id }) => {
				setLasts((prev) => withoutMessage(prev, id));
				refresh();
			},
			onMap: ignore,
			onMembers: ignore,
			onMessage: ({ emotes: used, item }) => {
				setEmotes((prev) => ({ ...prev, ...used }));
				setLasts((prev) => withMessage(prev, item));
			},
			onPresence: ignore,
			// A delete may be among what was missed: only the list knows.
			onResync: () => {
				setLasts(NO_LASTS);
				refresh();
			},
			onTyping: ignore,
		}),
		[refresh]
	);
	useChatStream({
		channelId: GLOBAL_CHANNEL,
		enabled,
		handlers,
		list: true,
		live: null,
	});
	return { emotes, lasts };
}
