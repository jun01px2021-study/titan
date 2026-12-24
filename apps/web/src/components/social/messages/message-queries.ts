"use client";

// The web client of private messages (#249). Every key starts with
// MESSAGES_KEY, which the live topic `messages` reads again when a message
// arrives or is read on another device.
import type {
	Conversation,
	ConversationPage,
	PrivateMessagesRead,
	SentPrivateMessage,
} from "@hype/contracts/private-messages";
import {
	type InfiniteData,
	useInfiniteQuery,
	useMutation,
	useQueryClient,
} from "@tanstack/react-query";
import { useEffect } from "react";

import { errorToast } from "@/components/social/feedback";
import type { AuthorSummary } from "@/components/social/types";
import { api } from "@/lib/api-client";
import { MESSAGES_KEY, NEWS_KEY } from "@/lib/live/query-keys";

export type InboxPage = ConversationPage<AuthorSummary>;
export type InboxRow = InboxPage["items"][number];
export type ConversationView = Conversation<AuthorSummary>;

const PATH = "/api/social/messages";
const inboxKey = [...MESSAGES_KEY, "inbox"] as const;
const conversationKey = (steamId: string) =>
	[...MESSAGES_KEY, "with", steamId] as const;

/** The inbox, the latest message first. `initial` is what the page read. */
export function useInbox(initial?: InboxPage) {
	return useInfiniteQuery({
		getNextPageParam: (last: InboxPage) => last.nextCursor ?? undefined,
		initialData: initial && { pageParams: [undefined], pages: [initial] },
		initialPageParam: undefined as string | undefined,
		queryFn: ({ pageParam }) => api.get<InboxPage>(PATH, { cursor: pageParam }),
		queryKey: inboxKey,
	});
}

/** The messages with one player, newest page first. */
export function useConversation(steamId: string, initial?: ConversationView) {
	return useInfiniteQuery({
		getNextPageParam: (last: ConversationView) => last.nextBefore ?? undefined,
		initialData: initial && { pageParams: [undefined], pages: [initial] },
		initialPageParam: undefined as number | undefined,
		queryFn: ({ pageParam }) =>
			api.get<ConversationView>(`${PATH}/${steamId}`, { before: pageParam }),
		queryKey: conversationKey(steamId),
	});
}

/** The emote images of every loaded page. */
export const emotesOf = (
	pages: readonly { emotes: Record<string, string> }[] | undefined
): Record<string, string> =>
	Object.assign({}, ...(pages ?? []).map((page) => page.emotes));

/** Puts a sent message at the end of the open conversation. */
function withMessage(
	data: InfiniteData<ConversationView, number | undefined> | undefined,
	{ emotes, ...message }: SentPrivateMessage
) {
	const [newest, ...older] = data?.pages ?? [];
	// The live refresh can be faster than the answer to the send.
	if (!(data && newest) || newest.items.some(({ id }) => id === message.id)) {
		return data;
	}
	return {
		...data,
		pages: [
			{
				...newest,
				emotes: { ...newest.emotes, ...emotes },
				items: [message, ...newest.items],
			},
			...older,
		],
	};
}

/**
 * Sends a message. The key belongs to the attempt, so sending the same text
 * again after a lost answer is still one message.
 */
export function useSendMessage(steamId: string) {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: ({
			key,
			mentions,
			text,
		}: {
			key: string;
			/** The players picked from the @ list (SteamID64s). */
			mentions: string[];
			text: string;
		}) =>
			api.post<SentPrivateMessage>(
				`${PATH}/${steamId}`,
				{ text, ...(mentions.length > 0 ? { mentions } : {}) },
				{ idempotencyKey: key }
			),
		onError: (error) => {
			errorToast(error, "Could not send the message. Try again.");
			// A block or a changed setting: the page then says so.
			queryClient.invalidateQueries({ queryKey: conversationKey(steamId) });
		},
		onSuccess: async (message) => {
			// A refresh that is under way was asked for before this message.
			await queryClient.cancelQueries({ queryKey: conversationKey(steamId) });
			queryClient.setQueryData<
				InfiniteData<ConversationView, number | undefined>
			>(conversationKey(steamId), (data) => withMessage(data, message));
			queryClient.invalidateQueries({ queryKey: MESSAGES_KEY });
		},
	});
}

/**
 * Marks the conversation read up to its newest message, once the page is on
 * screen: a tab in the background leaves it unread.
 */
export function useReadOnView(
	steamId: string,
	newest: number | undefined,
	unread: number
) {
	const queryClient = useQueryClient();
	const { mutate } = useMutation({
		mutationFn: (seq: number) =>
			api.put<PrivateMessagesRead>(`${PATH}/${steamId}/read`, { seq }),
		// A failure stays quiet: it is sent again with the next message or visit.
		onSuccess: () => {
			for (const queryKey of [MESSAGES_KEY, NEWS_KEY]) {
				queryClient.invalidateQueries({ queryKey });
			}
		},
	});
	useEffect(() => {
		if (!newest || unread === 0) {
			return;
		}
		const read = () => {
			if (document.visibilityState === "visible") {
				document.removeEventListener("visibilitychange", read);
				mutate(newest);
			}
		};
		document.addEventListener("visibilitychange", read);
		read();
		return () => document.removeEventListener("visibilitychange", read);
	}, [mutate, newest, unread]);
}
