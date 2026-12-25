"use client";

// The Friends, Followers and Following lists of a profile, in a dialog with a
// tab for each (like X), and on your own profile the friend requests (#149).
// A row says "Follows you" where it applies and has a follow button; in your
// own Friends list the button asks before it removes. A friend in their
// birthday window gets the birthday badge and "Send a gift" (the viewer's
// /birthday-gifts/friends, read once).
import type { BirthdayFriend } from "@hype/contracts/birthday-gifts";
import { plainPlayerName } from "@hype/contracts/colour-codes";
import type { FollowListKind } from "@hype/contracts/follows";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { Tabs, TabsList, TabsTrigger } from "@hype/ui/components/tabs";
import { type ReactNode, useMemo } from "react";

import { BirthdayFriendBadge } from "@/components/birthday/gifts/friend-badge";
import { useBirthdayFriends } from "@/components/birthday/gifts/use-birthday-friends";
import {
	FollowButton,
	FollowsYouBadge,
} from "@/components/social/follow-button";
import {
	type FollowRow,
	useFollowList,
} from "@/components/social/follow-queries";
import { FriendRowButton } from "@/components/social/friend-buttons";
import { useFriendList } from "@/components/social/friend-queries";
import { PeopleList, PersonRow } from "@/components/social/people-list";
import { useMe } from "@/hooks/use-me";
import { FriendRequestsList } from "./friend-requests-list";

/** The lists of a profile; `requests` only on your own. */
export type ProfileListKind = FollowListKind | "friends" | "requests";

const TABS: { label: string; ownOnly?: boolean; value: ProfileListKind }[] = [
	{ label: "Friends", value: "friends" },
	{ label: "Followers", value: "followers" },
	{ label: "Following", value: "following" },
	{ label: "Requests", ownOnly: true, value: "requests" },
];

const EMPTY: Record<
	Exclude<ProfileListKind, "requests">,
	{ text: string; title: string }
> = {
	followers: {
		text: "When someone follows this player, they show up here.",
		title: "No followers yet",
	},
	following: {
		text: "Players this player follows show up here.",
		title: "Not following anyone yet",
	},
	friends: {
		text: "Two players who follow each other are friends.",
		title: "No friends yet",
	},
};

/** Friends in their birthday window, by SteamID64. */
type BirthdayFriends = ReadonlyMap<string, BirthdayFriend>;

const seedOf = (row: FollowRow) => ({
	followedBy: row.followsYou,
	following: row.following,
});

function Row({
	action,
	birthday,
	row,
}: {
	action: ReactNode;
	birthday: BirthdayFriend | undefined;
	row: FollowRow;
}) {
	return (
		<PersonRow action={action} player={row.player}>
			<FollowsYouBadge
				className="block w-fit"
				seed={seedOf(row)}
				steamId={row.player.steamId}
			/>
			{birthday ? (
				<div className="mt-1">
					<BirthdayFriendBadge compact friend={birthday} />
				</div>
			) : null}
		</PersonRow>
	);
}

function FollowList({
	birthdays,
	kind,
	steamId,
}: {
	birthdays: BirthdayFriends;
	kind: FollowListKind;
	steamId: string;
}) {
	const list = useFollowList(steamId, kind, true);
	return (
		<PeopleList empty={EMPTY[kind]} list={list}>
			{(row) => (
				<Row
					action={
						<FollowButton seed={seedOf(row)} steamId={row.player.steamId} />
					}
					birthday={birthdays.get(row.player.steamId)}
					key={row.player.steamId}
					row={row}
				/>
			)}
		</PeopleList>
	);
}

function FriendList({
	birthdays,
	own,
	steamId,
}: {
	birthdays: BirthdayFriends;
	own: boolean;
	steamId: string;
}) {
	const list = useFriendList(steamId);
	return (
		<PeopleList empty={EMPTY.friends} list={list}>
			{(row) => {
				const { name, steamId: id } = row.player;
				return (
					<Row
						action={
							own ? (
								<FriendRowButton name={name} seed={seedOf(row)} steamId={id} />
							) : (
								<FollowButton seed={seedOf(row)} steamId={id} />
							)
						}
						birthday={birthdays.get(id)}
						key={id}
						row={row}
					/>
				);
			}}
		</PeopleList>
	);
}

function ListOf({
	birthdays,
	kind,
	own,
	steamId,
}: {
	birthdays: BirthdayFriends;
	kind: ProfileListKind;
	own: boolean;
	steamId: string;
}) {
	if (kind === "requests") {
		return <FriendRequestsList />;
	}
	return kind === "friends" ? (
		<FriendList birthdays={birthdays} own={own} steamId={steamId} />
	) : (
		<FollowList birthdays={birthdays} kind={kind} steamId={steamId} />
	);
}

/**
 * Open while `kind` is set; the tabs switch between the lists. A row leads
 * to another profile: the profile page keys the counts line by player, so the
 * dialog closes when that page arrives.
 */
export function FollowListDialog({
	steamId,
	name,
	kind,
	onKindChange,
	own,
}: {
	steamId: string;
	name: string;
	kind: ProfileListKind | null;
	onKindChange: (kind: ProfileListKind | null) => void;
	/** Your own profile: the Requests tab, and friends you can remove. */
	own: boolean;
}) {
	const close = () => onKindChange(null);
	// Some names carry colour codes, which plain text would show as they are.
	const shownName = plainPlayerName(name) || "Player";
	const me = useMe();
	const friends = useBirthdayFriends({
		enabled: kind !== null && Boolean(me.data),
	});
	const birthdays = useMemo<BirthdayFriends>(
		() => new Map(friends.data?.items.map((f) => [f.steamId, f]) ?? []),
		[friends.data]
	);
	return (
		<Dialog
			onOpenChange={(open) => {
				if (!open) {
					close();
				}
			}}
			open={kind !== null}
		>
			<DialogContent className="content-start gap-2 sm:max-w-md">
				<DialogHeader>
					<DialogTitle className="truncate pr-8">{shownName}</DialogTitle>
					<DialogDescription className="sr-only">
						The friends of {shownName}, players who follow {shownName}, and
						players {shownName} follows.
					</DialogDescription>
				</DialogHeader>
				{kind ? (
					<>
						<Tabs
							onValueChange={(next) => onKindChange(next as ProfileListKind)}
							value={kind}
						>
							<TabsList
								aria-label="Which list"
								className="w-full"
								variant="line"
							>
								{TABS.filter((tab) => own || !tab.ownOnly).map((tab) => (
									<TabsTrigger key={tab.value} value={tab.value}>
										{tab.label}
									</TabsTrigger>
								))}
							</TabsList>
						</Tabs>
						<div className="min-h-64">
							<ListOf
								birthdays={birthdays}
								key={kind}
								kind={kind}
								own={own}
								steamId={steamId}
							/>
						</div>
					</>
				) : null}
			</DialogContent>
		</Dialog>
	);
}
