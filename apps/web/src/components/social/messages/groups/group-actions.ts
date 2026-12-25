"use client";

// What a player can change in guild and group chats (#1964). Every change reads
// the list and the open chat again, also after a refusal: then the page shows
// what is true now (removed from the group, no longer an Officer).
import type {
	CreateGroupChatInput,
	EditGroupChatInput,
	GroupPlayersAdded,
} from "@hype/contracts/group-chats";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useId } from "react";

import { errorToast } from "@/components/social/feedback";
import { api } from "@/lib/api-client";
import { GROUP_CHATS_KEY, groupChatKey } from "@/lib/live/query-keys";
import { toast } from "@/lib/toast";

import { type ChatPlace, chatPath, GROUP_CHATS_PATH } from "./group-queries";

function useChatWrite<Input, Answer = unknown>({
	failed,
	id,
	running,
	write,
}: {
	/** Shown when the server gives no reason of its own. */
	failed: string;
	/** The chat it changes. */
	id?: string;
	/** Said while it runs, when the dialog that asked is gone (#1533). */
	running?: string;
	write: (input: Input) => Promise<Answer>;
}) {
	const queryClient = useQueryClient();
	const toastId = useId();
	return useMutation({
		mutationFn: write,
		onError: (error) => {
			errorToast(error, failed);
		},
		onMutate: () => {
			if (running) {
				toast.loading(running, { id: toastId });
			}
		},
		onSettled: () => {
			if (running) {
				toast.dismiss(toastId);
			}
			queryClient.invalidateQueries({ queryKey: GROUP_CHATS_KEY });
			if (id) {
				queryClient.invalidateQueries({ queryKey: groupChatKey(id) });
			}
		},
	});
}

export const useCreateGroup = () =>
	useChatWrite({
		failed: "Could not start the group. Try again.",
		write: ({ body, key }: { body: CreateGroupChatInput; key: string }) =>
			api.post<GroupPlayersAdded>(GROUP_CHATS_PATH, body, {
				idempotencyKey: key,
			}),
	});

export const useAddPlayers = ({ id, ref }: ChatPlace) =>
	useChatWrite({
		failed: "Could not add the players. Try again.",
		id,
		write: ({ key, players }: { key: string; players: string[] }) =>
			api.post<GroupPlayersAdded>(
				`${chatPath(ref)}/members`,
				{ players },
				{ idempotencyKey: key }
			),
	});

export const useEditGroup = ({ id, ref }: ChatPlace) =>
	useChatWrite({
		failed: "Could not save the group. Try again.",
		id,
		write: (body: EditGroupChatInput) =>
			api.patch<unknown>(chatPath(ref), body),
	});

export const useLeaveGroup = ({ id, ref }: ChatPlace) =>
	useChatWrite<undefined>({
		failed: "Could not leave the group. Try again.",
		id,
		running: "Leaving the group",
		write: () => api.post<unknown>(`${chatPath(ref)}/leave`),
	});

export const useMuteChat = ({ id, ref }: ChatPlace) =>
	useChatWrite({
		failed: "Could not change the notifications. Try again.",
		id,
		write: (muted: boolean) =>
			api.put<unknown>(`${chatPath(ref)}/muted`, { muted }),
	});

export const useRemoveMessage = ({ id, ref }: ChatPlace) =>
	useChatWrite({
		failed: "Could not remove the message. Try again.",
		id,
		running: "Removing the message",
		write: (messageId: string) =>
			api.delete<unknown>(`${chatPath(ref)}/messages/${messageId}`),
	});

export const useRemoveMember = ({ id, ref }: ChatPlace) =>
	useChatWrite({
		failed: "Could not remove the player. Try again.",
		id,
		write: (steamId: string) =>
			api.delete<unknown>(`${chatPath(ref)}/members/${steamId}`),
	});

export const useSilenceMember = ({ id, ref }: ChatPlace) =>
	useChatWrite({
		failed: "Could not change that. Try again.",
		id,
		write: ({ silenced, steamId }: { silenced: boolean; steamId: string }) =>
			api.put<unknown>(`${chatPath(ref)}/members/${steamId}/silenced`, {
				silenced,
			}),
	});

/** Accept or decline an invite into a group. */
export const useAnswerInvite = (id: string) =>
	useChatWrite({
		failed: "Could not answer the invite. Try again.",
		write: (answer: "accept" | "decline") =>
			api.post<unknown>(`${chatPath(id)}/invite/${answer}`),
	});
