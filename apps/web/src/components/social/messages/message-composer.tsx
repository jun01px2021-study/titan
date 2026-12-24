"use client";

// The message box of a conversation: the one Chat uses.
import { PRIVATE_MESSAGE_MAX } from "@hype/contracts/private-messages";

import { MessageBox } from "@/components/chat/message-box";
import { useAttemptKey } from "@/lib/attempt-keys";

import { useSendMessage } from "./message-queries";

/** The counter shows from here on. */
const NEAR_LIMIT = PRIVATE_MESSAGE_MAX - 100;

export function MessageComposer({
	name,
	steamId,
}: {
	name: string;
	steamId: string;
}) {
	const attempt = useAttemptKey();
	const send = useSendMessage(steamId);
	return (
		<MessageBox
			busy={send.isPending}
			countFrom={NEAR_LIMIT}
			label={`Message to ${name}`}
			maxLength={PRIVATE_MESSAGE_MAX}
			onSend={(text, mentions) =>
				send.mutateAsync(
					{
						key: attempt.keyFor({ mentions, steamId, text }),
						mentions,
						text,
					},
					{
						// Sent again, the text keeps this attempt's key, so a message
						// that did arrive is not sent twice.
						onError: (error) => attempt.settle(error),
						onSuccess: () => attempt.reset(),
					}
				)
			}
			placeholder="Write a message"
		/>
	);
}
