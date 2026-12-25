"use client";

// "5 Friends · 12 Following · 34 Followers" under a profile's name (like X),
// and on your own profile the friend requests to answer (#149). Each count
// opens its list, unless its owner does not show the lists to the viewer.
import type { FollowCounts } from "@hype/contracts/follows";
import dynamic from "next/dynamic";
import { useState } from "react";

import { preloadChunk, useOpenedOnce } from "@/components/core/lazy-dialog";
import { Num } from "@/components/core/num";

import {
	useFollowCounts,
	useViewerSteamId,
} from "@/components/social/follow-queries";
import { useFriendRequests } from "@/components/social/friend-queries";
import type { ProfileListKind } from "./follow-list-dialog";

// The lists open on a tap, so the dialog loads as its own chunk, and only
// once a list is first opened: a closed dialog rendered on the server would
// still pull the chunk into the profile's first load.
const loadListDialog = () => import("./follow-list-dialog");
const FollowListDialog = dynamic(
	() => loadListDialog().then((m) => m.FollowListDialog),
	{ ssr: false }
);
const preloadListDialog = preloadChunk(loadListDialog);

function Count({
	count,
	label,
	onOpen,
}: {
	count: number;
	label: string;
	onOpen?: () => void;
}) {
	const text = (
		<>
			{/* 12.3K from 10,000 up; Num puts the exact count in the tooltip. */}
			<span className="font-bold text-foreground tabular-nums">
				<Num value={count} />
			</span>{" "}
			{label}
		</>
	);
	if (!onOpen) {
		return <span>{text}</span>;
	}
	return (
		<button
			className="rounded-sm outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
			onClick={onOpen}
			onFocus={preloadListDialog}
			onPointerEnter={preloadListDialog}
			type="button"
		>
			{text}
		</button>
	);
}

export function FollowCountsLine({
	steamId,
	name,
	initial,
	listable,
}: {
	steamId: string;
	name: string;
	/** Counts rendered on the server, so the line does not pop in. */
	initial?: FollowCounts;
	/** False for a profile the viewer may not see: counts only, no lists. */
	listable: boolean;
}) {
	const counts = useFollowCounts(steamId, initial);
	const [kind, setKind] = useState<ProfileListKind | null>(null);
	const mounted = useOpenedOnce(kind !== null);
	const own = useViewerSteamId() === steamId;
	const requests = useFriendRequests("received", own).data?.pages[0]?.total;
	if (!counts.data) {
		return null;
	}
	const { followers, following, friends } = counts.data;
	// No friend count: the owner keeps these lists from this viewer.
	const shown = listable && typeof friends === "number";
	const open = (next: ProfileListKind) =>
		shown ? () => setKind(next) : undefined;
	return (
		<div className="flex flex-wrap gap-x-5 text-muted-foreground text-sm">
			{shown ? (
				<Count
					count={friends}
					label={friends === 1 ? "Friend" : "Friends"}
					onOpen={open("friends")}
				/>
			) : null}
			<Count count={following} label="Following" onOpen={open("following")} />
			<Count
				count={followers}
				label={followers === 1 ? "Follower" : "Followers"}
				onOpen={open("followers")}
			/>
			{shown && requests ? (
				<Count
					count={requests}
					label={requests === 1 ? "friend request" : "friend requests"}
					onOpen={open("requests")}
				/>
			) : null}
			{shown && mounted ? (
				<FollowListDialog
					kind={kind}
					name={name}
					onKindChange={setKind}
					own={own}
					steamId={steamId}
				/>
			) : null}
		</div>
	);
}
