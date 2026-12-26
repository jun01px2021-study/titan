"use client";

// Where a thread's Insights card goes (#1213): for its author and staff
// (mods and up, as the API checks); nothing for anyone else. The card and its
// chart load for them alone. The server draws it too: a card that comes later
// pushes the rest of the thread down on a phone (#1424).
import dynamic from "next/dynamic";
import type { ThreadDetail } from "./types";
import { useForumViewer } from "./use-forum-viewer";

const ThreadInsightsCard = dynamic(
	() => import("./thread-insights-card").then((m) => m.ThreadInsightsCard),
	// A boundary of its own: the page stays while this loads (#2081).
	{ loading: () => null }
);

export function ThreadInsightsSlot({
	detail,
	className,
}: {
	detail: ThreadDetail;
	className?: string;
}) {
	const { isMod } = useForumViewer();
	const { thread, viewer } = detail;
	if (thread.deleted !== 0 || !(viewer.isAuthor || isMod)) {
		return null;
	}
	return (
		<ThreadInsightsCard
			className={className}
			own={viewer.isAuthor}
			threadId={thread.id}
		/>
	);
}
