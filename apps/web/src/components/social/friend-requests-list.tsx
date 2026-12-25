"use client";

// The Requests tab of your own lists (#149): the friend requests you received,
// with Accept and Decline, and the ones you sent, which you can take back.
import type { FriendRequestKind } from "@hype/contracts/friend-requests";
import { ToggleGroup, ToggleGroupItem } from "@hype/ui/components/toggle-group";
import { useState } from "react";
import {
	AnswerButtons,
	RequestedButton,
} from "@/components/social/friend-buttons";
import { useFriendRequests } from "@/components/social/friend-queries";
import { PeopleList, PersonRow } from "@/components/social/people-list";
import { TimeAgo } from "@/components/social/time-ago";

const EMPTY: Record<FriendRequestKind, { text: string; title: string }> = {
	received: {
		text: "When a player asks to be your friend, you answer them here.",
		title: "No friend requests",
	},
	sent: {
		text: "Use Add friend on a player's profile to ask them.",
		title: "No requests sent",
	},
};

export function FriendRequestsList() {
	const [kind, setKind] = useState<FriendRequestKind>("received");
	const list = useFriendRequests(kind);
	const Buttons = kind === "received" ? AnswerButtons : RequestedButton;
	return (
		<>
			<ToggleGroup
				aria-label="Which requests"
				className="pb-1"
				// Pressing the chosen one again keeps it.
				onValueChange={(value) =>
					setKind((value[0] as FriendRequestKind | undefined) ?? kind)
				}
				size="sm"
				value={[kind]}
			>
				<ToggleGroupItem value="received">Received</ToggleGroupItem>
				<ToggleGroupItem value="sent">Sent</ToggleGroupItem>
			</ToggleGroup>
			<PeopleList empty={EMPTY[kind]} list={list}>
				{({ player, since }) => (
					<PersonRow
						action={<Buttons name={player.name} steamId={player.steamId} />}
						key={player.steamId}
						player={player}
					>
						<TimeAgo
							className="block w-fit text-muted-foreground text-xs"
							date={since}
						/>
					</PersonRow>
				)}
			</PeopleList>
		</>
	);
}
