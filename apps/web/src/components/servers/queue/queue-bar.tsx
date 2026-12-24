"use client";

import type {
	ServerQueueMatch,
	ServerQueueState,
} from "@hype/contracts/server-queue";
import { Button } from "@hype/ui/components/button";
import type { ReactNode } from "react";
import { useEffect, useRef, useState } from "react";

import { useNow } from "@/hooks/use-now";
import { toast } from "@/lib/toast";

import { announceJoin } from "../announce-join";
import { CONNECT_AFTER_MS, clock, queueNews, waitingLine } from "./queue-model";
import {
	rememberOpened,
	rememberQueue,
	wasOpened,
	wasQueued,
} from "./queue-storage";
import { useLeaveQueue, useServerQueue } from "./use-queue";

/** One bar at the bottom of any page, above the tab bar on a phone. */
function Bar({
	actions,
	line,
	title,
}: {
	actions: ReactNode;
	line: ReactNode;
	title: string;
}) {
	return (
		<section
			aria-label="Server queue"
			className="fixed inset-x-3 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-40 mx-auto flex max-w-xl flex-wrap items-center gap-3 rounded-2xl bg-card p-4 shadow-xl md:bottom-6"
		>
			<div className="min-w-0 flex-1 basis-52">
				<p className="truncate font-semibold leading-tight" role="status">
					{title}
				</p>
				<p className="mt-1 text-muted-foreground text-sm tabular-nums">
					{line}
				</p>
			</div>
			<div className="flex flex-1 gap-2 sm:flex-none">{actions}</div>
		</section>
	);
}

function LeaveButton({ children }: { children: ReactNode }) {
	const leave = useLeaveQueue();
	return (
		<Button
			busy={leave.isPending}
			className="flex-1"
			onClick={() => leave.mutate()}
			variant="outline"
		>
			{children}
		</Button>
	);
}

function WaitingBar({ state }: { state: ServerQueueState }) {
	const now = useNow();
	const waited = now - new Date(state.joinedAt ?? now).getTime();
	const party = state.party > 1 ? ` · party of ${state.party}` : "";
	return (
		<Bar
			actions={<LeaveButton>Leave queue</LeaveButton>}
			line={`${waitingLine(state)}${party} · ${clock(waited)}`}
			title={`In the queue for ${state.title}`}
		/>
	);
}

/** A phone cannot start the game: there the player connects from their PC. */
const isTouch = () => window.matchMedia("(pointer: coarse)").matches;

/** Under the server's name: what happens next. */
function matchedLine(
	match: ServerQueueMatch,
	now: number,
	{ left, opened, touch }: { left: number; opened: boolean; touch: boolean }
): string {
	if (!(opened || touch)) {
		return `${match.map} · connecting in ${Math.max(1, Math.ceil(left / 1000))} s`;
	}
	const kept = clock(new Date(match.reservedUntil).getTime() - now);
	return touch
		? `${match.map} · open Titan on your PC within ${kept}`
		: `${match.map} · your place is kept for ${kept}`;
}

/**
 * The place is kept: the site connects by itself after a few seconds, once
 * per match, unless the player says "Not now". A browser may ask first
 * whether the page may open Steam; the button works without that.
 */
function MatchedBar({ match }: { match: ServerQueueMatch }) {
	const now = useNow();
	const [since] = useState(() => Date.now());
	const [touch] = useState(isTouch);
	const [opened, setOpened] = useState(() => wasOpened(match.id));
	const left = since + CONNECT_AFTER_MS - now;
	const connect = () => {
		rememberOpened(match.id);
		setOpened(true);
		announceJoin();
		window.location.href = match.connectUrl;
	};
	const latest = useRef(connect);
	useEffect(() => {
		latest.current = connect;
	});
	const due = !(opened || touch) && left <= 0;
	useEffect(() => {
		if (!due) {
			return;
		}
		// Another tab may have opened the game in the meantime.
		if (wasOpened(match.id)) {
			setOpened(true);
		} else {
			latest.current();
		}
	}, [due, match.id]);
	return (
		<Bar
			actions={
				<>
					<LeaveButton>Not now</LeaveButton>
					<Button className="flex-1" onClick={connect}>
						{opened ? "Connect again" : "Connect now"}
					</Button>
				</>
			}
			line={matchedLine(match, now, { left, opened, touch })}
			title={`${match.server} is ready`}
		/>
	);
}

/** Toasts for what the bar itself does not show (`queueNews`). */
function useQueueNews(state: ServerQueueState | undefined) {
	const before = useRef<ServerQueueState | undefined>(undefined);
	useEffect(() => {
		if (!state) {
			return;
		}
		const news = queueNews(before.current, state);
		before.current = state;
		rememberQueue(state);
		if (news) {
			toast.info(news.title, { description: news.description });
		}
	}, [state]);
}

/**
 * The player's place in the server queue on every page (#510): what they wait
 * for, then the server they go to. After a refresh it comes back by itself.
 */
export function QueueBar() {
	const [ask] = useState(wasQueued);
	const { data: state } = useServerQueue({ ask, poll: true });
	useQueueNews(state);
	if (state?.state === "matched" && state.match) {
		return <MatchedBar key={state.match.id} match={state.match} />;
	}
	return state?.state === "waiting" ? <WaitingBar state={state} /> : null;
}
