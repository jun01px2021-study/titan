"use client";

import type { ChatStreamEvents } from "@hype/contracts/chat";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
	type LiveLasts,
	NO_LASTS,
	withMessage,
	withoutMessage,
	withoutPlayers,
} from "./channel-last";

/** Several reasons to read the list again at once make one read. */
const REFRESH_WAIT_MS = 300;
const NO_EMOTES: Record<string, string> = {};
const ignore = () => undefined;

/** What the list's stream tells; the website and the launcher each open one. */
export interface LastsHandlers {
	onBlocks: (data: ChatStreamEvents["blocks"]) => void;
	onDelete: (data: ChatStreamEvents["delete"]) => void;
	onMessage: (data: ChatStreamEvents["message"]) => void;
	onResync: () => void;
}

/**
 * The newest message of every channel, from the events of the list's own
 * stream (`handlers`): a line changes the moment somebody writes. What only
 * the server can tell, the message before a deleted one or a blocked player's,
 * is read again with the list.
 *
 * Kept beside the list's query, not written into it: each write there starts
 * its refresh interval over, and a busy chat would never refresh the maps and
 * player counts.
 */
export function useLasts(): {
	emotes: Record<string, string>;
	handlers: LastsHandlers;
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

	const handlers = useMemo<LastsHandlers>(
		() => ({
			onBlocks: ({ hidden }) => {
				setLasts((prev) => withoutPlayers(prev, hidden));
				refresh();
			},
			onDelete: ({ id }) => {
				setLasts((prev) => withoutMessage(prev, id));
				refresh();
			},
			onMessage: ({ emotes: used, item }) => {
				setEmotes((prev) => ({ ...prev, ...used }));
				setLasts((prev) => withMessage(prev, item));
			},
			// A delete may be among what was missed: only the list knows.
			onResync: () => {
				setLasts(NO_LASTS);
				refresh();
			},
		}),
		[refresh]
	);
	return { emotes, handlers, lasts };
}
