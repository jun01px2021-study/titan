"use client";

import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import Link from "next/link";

import { QueryError, SkeletonList } from "@/components/site/query-state";
import { ApiError } from "@/lib/api-client";
import { formatDateTime } from "@/lib/format";

import { PersonRow } from "../../people-list";
import { type ChatPlace, useMessageReads } from "./group-queries";

const LINE = "py-4 text-center text-muted-foreground text-sm";

function Reads({ chat, messageId }: { chat: ChatPlace; messageId: string }) {
	const { data, error, refetch } = useMessageReads(chat, messageId);
	if (error instanceof ApiError && error.code === "READ_TICKS_OFF") {
		return (
			<p className={LINE}>
				Your read ticks are off, so you cannot see who read your messages.{" "}
				<Link
					className="text-foreground underline underline-offset-4"
					href="/settings/privacy"
				>
					Change it in Settings
				</Link>
			</p>
		);
	}
	if (!data) {
		return error ? (
			<QueryError
				error={error}
				onRetry={() => refetch()}
				title="Couldn't load who read it"
			/>
		) : (
			<div className="space-y-2">
				<SkeletonList className="h-10 rounded-lg" count={3} />
			</div>
		);
	}
	if (data.items.length === 0) {
		return <p className={LINE}>Nobody yet.</p>;
	}
	return (
		<ul className="space-y-1">
			{data.items.map(({ at, player }) => (
				<PersonRow action={null} key={player.steamId} player={player}>
					<p className="text-muted-foreground text-xs">
						{at ? formatDateTime(at) : "Longer than 90 days ago"}
					</p>
				</PersonRow>
			))}
		</ul>
	);
}

/** Who read one of the viewer's messages, and when. */
export function ReadByDialog({
	chat,
	messageId,
	onOpenChange,
	open,
}: {
	chat: ChatPlace;
	messageId: string;
	onOpenChange: (open: boolean) => void;
	open: boolean;
}) {
	return (
		<Dialog onOpenChange={onOpenChange} open={open}>
			<DialogContent className="content-start">
				<DialogHeader>
					<DialogTitle>Read by</DialogTitle>
					<DialogDescription>
						Players who turned read ticks off are not in this list.
					</DialogDescription>
				</DialogHeader>
				<Reads chat={chat} messageId={messageId} />
			</DialogContent>
		</Dialog>
	);
}
