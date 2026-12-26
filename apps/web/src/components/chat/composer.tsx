"use client";

import type { PostMessageResponse } from "@hype/contracts/chat";
import { CHAT_MESSAGE_MAX } from "@hype/contracts/chat-limits";
import { useMutation } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { MessageBox } from "@/components/chat/message-box";
import type { BubbleSize } from "@/components/chat/message-bubbles";
import { ApiError, api } from "@/lib/api-client";
import { useAttemptKey } from "@/lib/attempt-keys";
import { toast } from "@/lib/toast";

interface Draft {
	mentions: string[];
	message: string;
}

/** The message box of a chat channel. */
export function Composer({
	channelId,
	disabled,
	onSent,
	onType,
	status,
	size,
}: {
	channelId: string;
	disabled: boolean;
	onSent: (data: PostMessageResponse) => void;
	onType?: (text: string) => void;
	status?: ReactNode;
	size?: BubbleSize;
}) {
	const attempt = useAttemptKey();
	const send = useMutation({
		mutationFn: ({ mentions, message }: Draft) => {
			const body = {
				channel: channelId,
				message,
				...(mentions.length > 0 ? { mentions } : {}),
			};
			return api.post<PostMessageResponse>("/api/chat/messages", body, {
				idempotencyKey: attempt.keyFor(body),
			});
		},
		onError: (error) => {
			// The box puts the text back: a resend reuses the attempt's key.
			toast.error(
				error instanceof ApiError && error.code === "RATE_LIMITED"
					? "Slow down: you are sending messages too quickly."
					: error.message
			);
		},
		onSuccess: (data) => {
			attempt.reset();
			onSent(data);
		},
	});
	return (
		<MessageBox
			busy={send.isPending}
			chat={`channel:${channelId}`}
			disabled={disabled}
			maxLength={CHAT_MESSAGE_MAX}
			onSend={(message, mentions) => send.mutateAsync({ mentions, message })}
			onType={onType}
			size={size}
			status={status}
		/>
	);
}
