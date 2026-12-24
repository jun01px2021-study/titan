"use client";

import type { InterestedTarget } from "@hype/contracts/interested";

import { useNow } from "@/hooks/use-now";

import { InterestedJoin } from "./interested-join";
import { isFresh, noticeTarget } from "./interested-model";

const CHECK_MS = 60_000;

function Answer({
	createdAt,
	onAnswered,
	target,
}: {
	createdAt: string;
	onAnswered: () => void;
	target: InterestedTarget;
}) {
	const now = useNow(CHECK_MS);
	return isFresh({ createdAt }, now) ? (
		// Above the row's own full-size link.
		<div className="pointer-events-auto relative z-10 mt-2 flex w-fit">
			<InterestedJoin onJoin={onAnswered} target={target} />
		</div>
	) : null;
}

/**
 * Join right on an "Enough players" notification (#1922), for as long as the
 * interest lasts. Nothing for any other notification.
 */
export function InterestedAnswer({
	notice,
	onAnswered,
}: {
	notice: { createdAt: string; href: string | null; type: string };
	onAnswered: () => void;
}) {
	const target = noticeTarget(notice);
	return target ? (
		<Answer
			createdAt={notice.createdAt}
			onAnswered={onAnswered}
			target={target}
		/>
	) : null;
}
