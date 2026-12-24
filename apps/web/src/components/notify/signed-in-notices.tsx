"use client";

import { ChallengeBar } from "@/components/servers/challenge-now/challenge-bar";
import { QueueBar } from "@/components/servers/queue/queue-bar";

import { FoundItemsWatcher } from "./found-items";
import { useNoticeToasts } from "./system-notice";

/**
 * Corner notices for notifications that arrive while the site is open, the
 * item-found window and the bars of the server queue and "Challenge now"
 * (loaded by notify-layer.tsx for a signed-in viewer).
 */
export function SignedInNotices({ unread }: { unread: number }) {
	useNoticeToasts(unread);
	return (
		<>
			<FoundItemsWatcher unread={unread} />
			<QueueBar />
			<ChallengeBar />
		</>
	);
}
