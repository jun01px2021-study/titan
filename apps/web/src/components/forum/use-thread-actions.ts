"use client";

import type {
	ForumNotifyLevel,
	NotifyLevelResponse,
} from "@hype/contracts/forum";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useInvalidateMe } from "@/hooks/use-me";
import { api } from "@/lib/api-client";
import { errorMessage } from "@/lib/error-message";
import { instantView, useInstantSave } from "@/lib/instant-save";
import { toast } from "@/lib/toast";
import { type OwnReaction, withReaction } from "./own-reaction";
import {
	type ReactionGroup,
	rewardMessage,
	type ThreadDetail,
	type ToggleReactionResponse,
} from "./types";

export const threadKey = (id: string) => ["forum", "thread", id] as const;

/** Said once a thread's notification level is saved (#1232). */
const LEVEL_SAVED: Record<ForumNotifyLevel, string> = {
	muted: "Muted. This thread sends you no notifications.",
	normal: "Normal. You hear about replies to you and mentions.",
	watching: "Watching. You hear about every reply.",
};

function moderatedMessage(
	body: { locked?: boolean; pinned?: boolean },
	r: { locked: boolean; pinned: boolean }
): string {
	if (body.locked !== undefined) {
		return r.locked
			? "Locked. Nobody can reply."
			: "Unlocked. Replies are open again.";
	}
	return r.pinned ? "Pinned. It stays at the top of the forum." : "Unpinned.";
}

const withReactions = (
	detail: ThreadDetail,
	reactions: ReactionGroup[]
): ThreadDetail => ({
	...detail,
	reactions,
	stats: {
		...detail.stats,
		reactions: reactions.reduce((n, g) => n + g.count, 0),
	},
});

export function useThreadActions(detail: ThreadDetail) {
	const queryClient = useQueryClient();
	const router = useRouter();
	const invalidateMe = useInvalidateMe();
	const { id } = detail.thread;
	const setDetail = (patch: (d: ThreadDetail) => ThreadDetail) =>
		queryClient.setQueryData<ThreadDetail>(threadKey(id), (d) =>
			d ? patch(d) : d
		);
	const refresh = () => {
		queryClient.invalidateQueries({ queryKey: threadKey(id) });
	};
	/**
	 * After a staff change: fresh thread data, forum lists (their lock and pin
	 * marks), and the page's server render (the reply composer reads the lock
	 * there), so Back and Forward show the new state too (#1172).
	 */
	const changed = () => {
		queryClient.invalidateQueries({ queryKey: ["forum"] });
		router.refresh();
	};

	const notifyLevel = useInstantSave<ForumNotifyLevel, NotifyLevelResponse>({
		failed: () => "Notifications were not changed",
		onSaved: ({ level }) => {
			toast.success(LEVEL_SAVED[level]);
		},
		refresh,
		save: (level) =>
			api.put<NotifyLevelResponse>(`/api/forum/threads/${id}/notify-level`, {
				level,
			}),
		scope: threadKey(id),
		views: [
			instantView<ThreadDetail, ForumNotifyLevel>({
				queryKey: threadKey(id),
				show: (d, level) => ({
					...d,
					viewer: {
						...d.viewer,
						notifyLevel: level,
						subscribed: level === "watching",
					},
				}),
			}),
		],
	});
	const react = useInstantSave<OwnReaction, ToggleReactionResponse>({
		failed: ({ reacted }) =>
			reacted ? "Reaction was not added" : "Reaction was not removed",
		onSaved: (r) => {
			const reward = rewardMessage(r.reward);
			if (reward) {
				toast.success(reward);
				invalidateMe();
			}
		},
		refresh,
		save: ({ emote, reacted }) =>
			api.put<ToggleReactionResponse>(`/api/forum/threads/${id}/reactions`, {
				emoteId: emote.id,
				reacted,
			}),
		scope: threadKey(id),
		views: [
			instantView<ThreadDetail, OwnReaction, ToggleReactionResponse>({
				queryKey: threadKey(id),
				saved: (d, _reaction, r) => withReactions(d, r.reactions),
				show: (d, reaction) =>
					withReactions(d, withReaction(d.reactions, reaction)),
			}),
		],
	});
	const remove = useMutation({
		mutationFn: () => api.delete(`/api/forum/threads/${id}`),
		onError: (e) => toast.error(errorMessage(e)),
		onSuccess: () => {
			toast.success("Thread deleted.");
			queryClient.invalidateQueries({ queryKey: ["forum"] });
			router.push("/forum");
		},
	});
	const moderate = useMutation({
		mutationFn: (body: { locked?: boolean; pinned?: boolean }) =>
			api.patch<{ locked: boolean; pinned: boolean }>(
				`/api/forum/threads/${id}/moderation`,
				body
			),
		onError: (e) => toast.error(errorMessage(e)),
		onSuccess: (r, body) => {
			setDetail((d) => ({ ...d, thread: { ...d.thread, ...r } }));
			toast.success(moderatedMessage(body, r));
			changed();
		},
	});
	return {
		changed,
		moderate,
		notifyLevel,
		react,
		refresh,
		remove,
		setDetail,
	};
}

export type ThreadActions = ReturnType<typeof useThreadActions>;
