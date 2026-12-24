"use client";

// The messages of one conversation (#249), oldest at the top. The scroller
// is a reversed column around one normal block: the browser itself starts it
// at the newest message, keeps it there when one arrives, and leaves the
// place alone when older ones load above.
import type { PrivateMessage } from "@hype/contracts/private-messages";
import { Bubble, BubbleContent } from "@hype/ui/components/bubble";
import { Button } from "@hype/ui/components/button";
import { cn } from "@hype/ui/lib/utils";
import { FlagIcon } from "lucide-react";
import type { ReactNode } from "react";

import { MessageText } from "@/components/chat/message-text";
import { TimeAgo } from "@/components/social/time-ago";
import { ReportContentDialog } from "@/components/support/report-content-dialog";

import { MessageTicks } from "./message-ticks";

/** Messages closer together than this share one time under the last one. */
const GROUP_MS = 5 * 60_000;

/**
 * `message` ends a run by one player: its time shows under it. So does the
 * last one that was read, with the ticks that say so.
 */
function endsRun(message: PrivateMessage, next: PrivateMessage | undefined) {
	return !(
		next &&
		next.mine === message.mine &&
		Boolean(next.readAt) === Boolean(message.readAt) &&
		Date.parse(next.at) - Date.parse(message.at) < GROUP_MS
	);
}

function MessageRow({
	emotes,
	last,
	message,
	name,
}: {
	emotes: Record<string, string>;
	last: boolean;
	message: PrivateMessage;
	name: string;
}) {
	const { mine } = message;
	return (
		<li className={cn("flex flex-col", last ? "pb-3" : "pb-1")}>
			<div className={cn("flex items-center gap-1", mine && "justify-end")}>
				<Bubble
					align={mine ? "end" : "start"}
					variant={mine ? "tinted" : "muted"}
				>
					<BubbleContent className="whitespace-pre-wrap text-[15px]">
						<span className="sr-only">{mine ? "You: " : `${name}: `}</span>
						<MessageText
							emotes={emotes}
							mentions={message.mentions}
							text={message.text}
						/>
					</BubbleContent>
				</Bubble>
				{mine ? null : (
					<ReportContentDialog
						targetId={message.id}
						trigger={
							<Button
								aria-label="Report this message"
								className="shrink-0 text-muted-foreground opacity-60 hover:opacity-100 focus-visible:opacity-100"
								size="icon-sm"
								title="Report this message to staff"
								variant="ghost"
							/>
						}
						type="private_message"
					>
						<FlagIcon />
					</ReportContentDialog>
				)}
			</div>
			{last ? (
				<div
					className={cn(
						"mt-1 flex items-center gap-1 px-1 text-muted-foreground text-xs",
						mine ? "self-end" : "self-start"
					)}
				>
					<TimeAgo date={message.at} />
					{mine ? <MessageTicks message={message} /> : null}
				</div>
			) : null}
		</li>
	);
}

export function MessageList({
	emotes,
	messages,
	name,
	older,
}: {
	/** Emote name to image, for all of `messages`. */
	emotes: Record<string, string>;
	/** Newest first, as the server sends them. */
	messages: readonly PrivateMessage[];
	name: string;
	/** The control above the oldest loaded message. */
	older?: ReactNode;
}) {
	const shown = messages.toReversed();
	return (
		<section
			aria-label={`Messages with ${name}`}
			className="relative flex min-h-0 flex-1 flex-col-reverse overflow-y-auto overscroll-contain px-4 md:px-6"
			// Keyboards scroll it with the arrow keys, also without a button in it.
			// biome-ignore lint/a11y/noNoninteractiveTabindex: a scrollable region
			tabIndex={0}
		>
			<div className="pt-3">
				{older}
				<div aria-live="polite" aria-relevant="additions" role="log">
					<ul>
						{shown.map((message, i) => (
							<MessageRow
								emotes={emotes}
								key={message.id}
								last={endsRun(message, shown[i + 1])}
								message={message}
								name={name}
							/>
						))}
					</ul>
				</div>
			</div>
		</section>
	);
}
