"use client";

import type {
	TopicStaffAction,
	TopicState,
} from "@hype/contracts/support-topics";
import { Button } from "@hype/ui/components/button";
import { GlobeIcon, LockIcon, LockOpenIcon, ShieldIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { useSubmit } from "@/components/support/use-submit";
import { api } from "@/lib/api-client";

import { topicPath } from "./format";
import { TopicStateBadges } from "./topic-badges";

const DONE: Record<TopicStaffAction, string> = {
	hide: "The topic is private now. Its owner is told.",
	lock: "The topic is locked. Nobody can comment on it.",
	show: "The topic is allowed again. Its owner is told.",
	unlock: "The topic is open for comments again.",
};

function staffNote({ locked, shared, visibility }: TopicState): string {
	if (visibility === "hidden") {
		return shared
			? "Staff made it private. Allowed again, everyone can read it."
			: "Staff made it private, and its owner took it back.";
	}
	if (visibility === "withdrawn") {
		return "Its owner took it back. Only they can make it public again.";
	}
	return locked
		? "Everyone can read it. Nobody can comment on it."
		: "Everyone can read it and comment on it.";
}

/**
 * Staff side of a public support topic (#166), on the topic and on its
 * ticket: make it private, allow it again, lock or unlock it. Staff can never
 * make a ticket public.
 */
export function TopicStaffControls({
	link = false,
	topic,
}: {
	/** Links to the topic: on the ticket's page. */
	link?: boolean;
	topic: TopicState;
}) {
	const router = useRouter();
	const change = useSubmit(
		async (action: TopicStaffAction) => {
			await api.patch<TopicState>(`/api/support/admin/topics/${topic.number}`, {
				action,
			});
			return action;
		},
		{ onSuccess: () => router.refresh(), success: (action) => DONE[action] }
	);
	const hidden = topic.visibility === "hidden";
	return (
		<section
			aria-label="Public topic, staff"
			className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-tint p-4"
		>
			<div className="min-w-0 space-y-1 text-sm">
				<div className="flex flex-wrap items-center gap-2">
					<h2 className="font-medium text-sm">
						{link ? (
							<Link
								className="text-primary underline-offset-4 hover:underline"
								href={topicPath(topic.number)}
							>
								Public topic
							</Link>
						) : (
							"Staff"
						)}
					</h2>
					<TopicStateBadges topic={topic} />
				</div>
				<p className="text-muted-foreground">{staffNote(topic)}</p>
			</div>
			<div className="flex flex-wrap gap-2">
				<Button
					busy={change.isPending}
					onClick={() => change.mutate(topic.locked ? "unlock" : "lock")}
					size="sm"
					variant="outline"
				>
					{topic.locked ? <LockOpenIcon /> : <LockIcon />}
					{topic.locked ? "Unlock" : "Lock"}
				</Button>
				<Button
					busy={change.isPending}
					onClick={() => change.mutate(hidden ? "show" : "hide")}
					size="sm"
					variant="outline"
				>
					{hidden ? <GlobeIcon /> : <ShieldIcon />}
					{hidden ? "Allow again" : "Make private"}
				</Button>
			</div>
		</section>
	);
}
