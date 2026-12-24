"use client";

// The message box of a conversation, looking and working like chat's: Enter
// sends, Shift+Enter breaks the line, and the send button shows with text.
import { PRIVATE_MESSAGE_MAX } from "@hype/contracts/private-messages";
import { Button } from "@hype/ui/components/button";
import { PlainTextarea } from "@hype/ui/components/plain-input";
import { Spinner } from "@hype/ui/components/spinner";
import { ArrowUpIcon } from "lucide-react";
import { type FormEvent, type KeyboardEvent, useRef, useState } from "react";

import { useAttemptKey } from "@/lib/attempt-keys";
import { isSubmitEnter } from "@/lib/keys";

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
	const [draft, setDraft] = useState("");
	const box = useRef<HTMLTextAreaElement>(null);
	const attempt = useAttemptKey();
	const send = useSendMessage(steamId);

	const submit = (event?: FormEvent) => {
		event?.preventDefault();
		const text = draft.trim();
		if (!text || send.isPending) {
			return;
		}
		setDraft("");
		send.mutate(
			{ key: attempt.keyFor({ steamId, text }), text },
			{
				onError: (error) => {
					// The text comes back; sent again it keeps this attempt's key, so
					// a message that did arrive is not sent twice.
					attempt.settle(error);
					setDraft((now) => now || text);
				},
				onSuccess: () => attempt.reset(),
			}
		);
		// The send button goes away with the text: keep the focus in the box.
		box.current?.focus();
	};

	const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
		if (isSubmitEnter(event) && !event.shiftKey) {
			event.preventDefault();
			submit();
		}
	};

	return (
		<form className="px-4 pt-2 pb-4" onSubmit={submit}>
			{draft.length >= NEAR_LIMIT ? (
				<p
					className="px-4 pb-1 text-right text-muted-foreground text-xs tabular-nums"
					role="status"
				>
					{draft.length} of {PRIVATE_MESSAGE_MAX} characters
				</p>
			) : null}
			<div className="flex min-w-0 items-end rounded-[22px] bg-input transition-shadow focus-within:ring-2 focus-within:ring-ring">
				<PlainTextarea
					aria-label={`Message to ${name}`}
					// 16 px on phones: smaller text makes iOS zoom in on focus.
					className="field-sizing-content max-h-[8.5rem] min-h-10 min-w-0 flex-1 resize-none bg-transparent px-4 py-2 text-base leading-6 outline-none placeholder:text-muted-foreground md:text-[15px]"
					data-chat-input
					maxLength={PRIVATE_MESSAGE_MAX}
					onChange={(event) => setDraft(event.target.value)}
					onKeyDown={onKeyDown}
					placeholder="Write a message"
					ref={box}
					rows={1}
					value={draft}
				/>
				{draft.trim() !== "" || send.isPending ? (
					<Button
						aria-label="Send message"
						busy={send.isPending}
						className="m-1 size-8 shrink-0 rounded-full bg-brand text-brand-foreground hover:bg-brand/85"
						size="icon"
						type="submit"
					>
						{send.isPending ? <Spinner /> : <ArrowUpIcon />}
					</Button>
				) : null}
			</div>
		</form>
	);
}
