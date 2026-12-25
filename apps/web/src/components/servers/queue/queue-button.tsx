"use client";

import type { ServerQueueState } from "@hype/contracts/server-queue";
import { Spinner } from "@hype/ui/components/spinner";
import { CircleCheckIcon, LogOutIcon, UsersIcon } from "lucide-react";
import { usePathname } from "next/navigation";

import { useMe } from "@/hooks/use-me";
import { useNow } from "@/hooks/use-now";
import { steamSignInUrl } from "@/lib/steam-sign-in";

import type { Playlist } from "../playlists/playlist-model";
import { isQueued, queueServerIds, searchLines } from "./queue-model";
import { useJoinQueue, useLeaveQueue, useServerQueue } from "./use-queue";

const LOOK = "lobby-secondary mt-2 w-full justify-center";

/** Searching, then Match found. The queue's own bar says it out loud. */
function SearchState({ state }: { state: ServerQueueState }) {
	const { found, line, title } = searchLines(state, useNow());
	return (
		<div className="playlist-search" data-found={found ? "" : undefined}>
			{found ? (
				<CircleCheckIcon aria-hidden="true" className="size-6 shrink-0" />
			) : (
				<Spinner className="size-6 shrink-0" />
			)}
			<div className="min-w-0">
				<p className="font-semibold tabular-nums">{title}</p>
				<p className="text-sm opacity-85">{line}</p>
			</div>
		</div>
	);
}

/**
 * Under PLAY on the playlist's card: wait until enough players want this
 * playlist, then connect together (#510). In the queue for it already, it says
 * how the search goes and the same button leaves; signed out it is the Steam
 * sign-in link.
 */
export function QueueButton({ playlist }: { playlist: Playlist }) {
	const pathname = usePathname();
	const { data: me } = useMe();
	const { data: queue } = useServerQueue({ ask: Boolean(me) });
	const join = useJoinQueue();
	const leave = useLeaveQueue();
	if (!me) {
		return (
			<a className={LOOK} href={steamSignInUrl(pathname || "/servers")}>
				<UsersIcon aria-hidden="true" className="size-4" />
				Sign in to queue
			</a>
		);
	}
	if (isQueued(queue) && queue?.title === playlist.name) {
		return (
			<>
				<SearchState state={queue} />
				<button
					className={LOOK}
					disabled={leave.isPending}
					onClick={() => leave.mutate()}
					type="button"
				>
					{leave.isPending ? (
						<Spinner />
					) : (
						<LogOutIcon aria-hidden="true" className="size-4" />
					)}
					Leave queue
				</button>
			</>
		);
	}
	return (
		<button
			className={LOOK}
			disabled={join.isPending}
			onClick={() =>
				join.mutate({
					serverIds: queueServerIds(playlist.rows),
					title: playlist.name,
				})
			}
			type="button"
		>
			{join.isPending ? (
				<Spinner />
			) : (
				<UsersIcon aria-hidden="true" className="size-4" />
			)}
			Join queue
		</button>
	);
}
