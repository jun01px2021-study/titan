"use client";

import type { ThreadDraftPart } from "@hype/contracts/social-limits";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";

import { liveDrafts } from "@/components/social/live-drafts";
import { useInvalidateMe } from "@/hooks/use-me";
import { api } from "@/lib/api-client";
import { useAttemptKey } from "@/lib/attempt-keys";
import { errorMessage } from "@/lib/error-message";
import type { DraftSession } from "@/lib/post-draft-session";
import { toast } from "@/lib/toast";
import { threadHref } from "./thread-card";
import {
	type CreateThreadResponse,
	type DailyReward,
	rewardMessage,
} from "./types";
import { useForumViewer } from "./use-forum-viewer";

type Poll = NonNullable<ThreadDraftPart["poll"]>;

/** What the poll is sent with (null: no poll). */
function wantedPoll(poll: Poll | null): Poll | null {
	const question = poll?.question.trim();
	return poll && question
		? {
				length: poll.length,
				options: poll.options.map((o) => o.trim()).filter(Boolean),
				question,
			}
		: null;
}

/**
 * Creates the thread that is written, or saves the edited one (`editedId`),
 * and opens it. For the New Thread and Edit Thread form and Home's box
 * (#529). `session` is the draft of a new one.
 */
export function useSaveThread({
	editedId,
	message,
	onSaved,
	session = null,
	thread,
}: {
	editedId?: string;
	message: string;
	/** After the thread's page was asked for. */
	onSaved?: () => void;
	session?: DraftSession | null;
	thread: ThreadDraftPart;
}) {
	const router = useRouter();
	const queryClient = useQueryClient();
	const invalidateMe = useInvalidateMe();
	const { isAdmin } = useForumViewer();
	const attempt = useAttemptKey();
	const { locked, pinned, tagIds, title } = thread;
	return useMutation({
		mutationFn: () => {
			const wanted = wantedPoll(thread.poll);
			if (wanted && wanted.options.length < 2) {
				return Promise.reject(new Error("A poll needs at least 2 options."));
			}
			const body = {
				message,
				tagIds,
				title,
				...(isAdmin ? { locked, pinned } : {}),
			};
			if (editedId) {
				return api.patch<{ id: string }>(
					`/api/forum/threads/${editedId}`,
					body,
					{ idempotencyKey: attempt.keyFor({ body, id: editedId }) }
				);
			}
			const createBody = { ...body, poll: wanted };
			return api.post<CreateThreadResponse>("/api/forum/threads", createBody, {
				idempotencyKey: attempt.keyFor(createBody),
			});
		},
		onError: (error) => {
			if (session) {
				session.sending(false);
				liveDrafts.putBack(session);
			}
			toast.error(errorMessage(error));
		},
		onMutate: () => session?.sending(true),
		onSuccess: (result) => {
			attempt.reset();
			// The form stays as it is until the new thread's page is there.
			session?.posted().catch(() => undefined);
			queryClient.invalidateQueries({ queryKey: ["forum"] });
			const reward =
				"reward" in result ? rewardMessage(result.reward as DailyReward) : null;
			if (reward) {
				toast.success(reward);
				invalidateMe();
			} else {
				toast.success(editedId ? "Thread updated." : "Thread created.");
			}
			router.push(threadHref(result.id));
			router.refresh();
			onSaved?.();
		},
	});
}
