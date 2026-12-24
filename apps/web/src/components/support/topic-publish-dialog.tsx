"use client";

import { htmlToPlainText } from "@hype/contracts/html-text";
import type { TicketThread } from "@hype/contracts/support";
import {
	TOPIC_REPLIES_MAX,
	type TopicPublishRequest,
	type TopicState,
} from "@hype/contracts/support-topics";
import { Button } from "@hype/ui/components/button";
import { Checkbox } from "@hype/ui/components/checkbox";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "@hype/ui/components/dialog";
import { Label } from "@hype/ui/components/label";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { ViewerDate } from "@/components/core/viewer-date";
import { useSubmit } from "@/components/support/use-submit";
import { api } from "@/lib/api-client";

/** One message with its checkbox: who, when and what it says. */
function MessageChoice({
	at,
	checked,
	disabled,
	html,
	onChange,
	who,
}: {
	at: string;
	checked: boolean;
	disabled?: boolean;
	html: string;
	onChange?: (checked: boolean) => void;
	who: string;
}) {
	return (
		<Label className="flex items-start gap-2.5 rounded-lg bg-tint p-3 font-normal">
			<Checkbox
				checked={checked}
				className="mt-0.5"
				disabled={disabled}
				onCheckedChange={(next) => onChange?.(next === true)}
			/>
			<span className="min-w-0 flex-1 space-y-1 leading-snug">
				<span className="flex flex-wrap justify-between gap-x-3 text-muted-foreground text-xs">
					<span>{who}</span>
					<ViewerDate at={at} format="time" />
				</span>
				<span className="line-clamp-4 break-words">
					{htmlToPlainText(html)}
				</span>
			</span>
		</Label>
	);
}

/**
 * The owner chooses what everyone may read of their ticket (#166): its own
 * text always, and each reply only when they pick it. The first time nothing
 * is picked for them; later the box shows what is public now.
 */
export function TopicPublishDialog({
	label,
	publicIds,
	thread,
}: {
	/** The button that opens it. */
	label: string;
	/** The replies that are public now. */
	publicIds: readonly string[];
	thread: TicketThread;
}) {
	const router = useRouter();
	const [open, setOpen] = useState(false);
	const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
	const { replies, ticket } = thread;

	const change = (next: boolean) => {
		if (next) {
			setPicked(
				new Set(replies.map((r) => r.id).filter((id) => publicIds.includes(id)))
			);
		}
		setOpen(next);
	};
	const toggle = (id: string, on: boolean) =>
		setPicked((before) => {
			const next = new Set(before);
			if (on) {
				next.add(id);
			} else {
				next.delete(id);
			}
			return next;
		});

	const publish = useSubmit(
		() =>
			api.put<TopicState>(`/api/support/tickets/${ticket.number}/topic`, {
				replyIds: [...picked],
			} satisfies TopicPublishRequest),
		{
			onSuccess: () => {
				setOpen(false);
				router.refresh();
			},
			success: "Your ticket is a public topic now.",
		}
	);
	const full = picked.size >= TOPIC_REPLIES_MAX;

	return (
		<Dialog onOpenChange={change} open={open}>
			<DialogTrigger render={<Button size="sm" />}>{label}</DialogTrigger>
			<DialogContent className="sm:max-w-lg">
				<DialogHeader>
					<DialogTitle>What can everyone read?</DialogTitle>
					<DialogDescription>
						Everyone will see your name, the subject and the messages you pick,
						also in search. Files, later replies and everything you do not pick
						stay private. Check that no message has private details in it.
					</DialogDescription>
				</DialogHeader>
				<div className="space-y-2">
					<p className="break-words font-medium text-sm">{ticket.subject}</p>
					<MessageChoice
						at={ticket.createdAt}
						checked
						disabled
						html={ticket.html}
						who="Your ticket, always shown"
					/>
					{replies.map((r) => (
						<MessageChoice
							at={r.createdAt}
							checked={picked.has(r.id)}
							disabled={full && !picked.has(r.id)}
							html={r.html}
							key={r.id}
							onChange={(on) => toggle(r.id, on)}
							who={r.staff ? "Reply from staff" : "Your reply"}
						/>
					))}
					{full ? (
						<p className="text-muted-foreground text-xs">
							A topic shows up to {TOPIC_REPLIES_MAX} replies.
						</p>
					) : null}
				</div>
				<DialogFooter>
					<Button
						onClick={() => setOpen(false)}
						type="button"
						variant="secondary"
					>
						Cancel
					</Button>
					<Button
						busy={publish.isPending}
						onClick={() => publish.mutate(undefined)}
						type="button"
					>
						Make public
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
