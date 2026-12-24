import type { TicketThread } from "@hype/contracts/support";
import type { TicketTopic } from "@hype/contracts/support-topics";
import { buttonVariants } from "@hype/ui/components/button";
import Link from "next/link";

import { topicPath } from "./format";
import { TopicStateBadges } from "./topic-badges";
import { TopicPublishDialog } from "./topic-publish-dialog";
import { TopicWithdrawButton } from "./topic-withdraw-button";

function ownerNote({ current }: TicketTopic): string {
	if (!current) {
		return "Only you and staff can read this ticket. You can make it a public topic, so other players can read it and reply.";
	}
	if (current.visibility === "hidden") {
		return current.shared
			? "Staff made your topic private. If they allow it again, everyone can read it."
			: "Staff made your topic private, and it stays private.";
	}
	if (current.visibility === "withdrawn") {
		return "You made this topic private. Only you and staff can read it.";
	}
	return "Everyone can read the messages you picked. New replies here stay private until you pick them.";
}

/** Who can read the viewer's own ticket, and the way to change it (#166). */
export function TopicPanel({ thread }: { thread: TicketThread }) {
	const { topic } = thread;
	if (!(topic?.current || topic?.canPublish)) {
		return null;
	}
	const { canPublish, current } = topic;
	const isPublic = current?.visibility === "public";
	return (
		<section
			aria-label="Who can read this ticket"
			className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-tint p-4"
		>
			<div className="min-w-0 max-w-prose space-y-1 text-sm">
				<div className="flex flex-wrap items-center gap-2">
					<h2 className="font-medium text-sm">Who can read this</h2>
					<TopicStateBadges
						topic={current ?? { locked: false, visibility: "withdrawn" }}
					/>
				</div>
				<p className="text-muted-foreground">{ownerNote(topic)}</p>
			</div>
			<div className="flex flex-wrap gap-2">
				{current && isPublic ? (
					<Link
						className={buttonVariants({ size: "sm", variant: "ghost" })}
						href={topicPath(current.number)}
					>
						Open topic
					</Link>
				) : null}
				{current?.shared ? (
					<TopicWithdrawButton number={current.number} />
				) : null}
				{canPublish ? (
					<TopicPublishDialog
						label={isPublic ? "Change what is public" : "Make public"}
						publicIds={current?.replyIds ?? []}
						thread={thread}
					/>
				) : null}
			</div>
		</section>
	);
}
