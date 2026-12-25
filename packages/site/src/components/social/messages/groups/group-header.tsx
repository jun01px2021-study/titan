"use client";

// The top of a guild or group chat (#1964): its picture and name, who is in
// it, the bell, and a menu with the rest.
import type { GroupChatRank } from "@hype/contracts/group-chats";
import { Button } from "@hype/ui/components/button";
import { BellIcon, BellOffIcon } from "lucide-react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { lazy, type ReactNode, useState } from "react";

import { ActionsButton } from "@/components/core/actions-button";
import { ConfirmDialog } from "@/components/core/confirm-button";
import { preloadChunk } from "@/components/core/lazy-dialog";
import { LazyMenu } from "@/components/core/lazy-menu";
import { countLabel } from "@/lib/format";

import { BackToInbox } from "../conversation-parts";
import { useLeaveGroup, useMuteChat } from "./group-actions";
import { GroupAvatar } from "./group-avatar";
import type { ChatCard } from "./group-queries";

export type GroupDialog = "add" | "edit" | "leave" | "members";

const loadMenu = () => import("./group-menu");
const GroupMenu = lazy(loadMenu);
const preload = preloadChunk(loadMenu);

const AddPlayersDialog = dynamic(
	() => import("./add-players-dialog").then((m) => m.AddPlayersDialog),
	{ ssr: false }
);
const EditGroupDialog = dynamic(
	() => import("./edit-group-dialog").then((m) => m.EditGroupDialog),
	{ ssr: false }
);
const MembersDialog = dynamic(
	() => import("./members-dialog").then((m) => m.MembersDialog),
	{ ssr: false }
);

const TRIGGER = (
	<ActionsButton className="rounded-full" label="Chat options" size="icon-lg" />
);

/** The bar itself; the loading screen draws it without `children`. */
export function HeaderBar({
	chat,
	children,
	onMembers,
}: {
	chat: ChatCard;
	children?: ReactNode;
	onMembers?: () => void;
}) {
	return (
		<header className="flex items-center gap-3 px-3 py-3 md:px-5">
			<BackToInbox />
			<GroupAvatar chat={chat} className="size-10" />
			<div className="min-w-0 flex-1">
				<h1 className="truncate font-bold text-[15px]">{chat.name}</h1>
				<button
					aria-haspopup="dialog"
					className="relative block max-w-full truncate rounded-sm text-left text-muted-foreground text-xs outline-none after:absolute after:-inset-1.5 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
					onClick={onMembers}
					type="button"
				>
					{chat.kind === "guild" ? "Guild chat · " : null}
					{countLabel(chat.memberCount, "player")}
				</button>
			</div>
			{children}
		</header>
	);
}

/** Notifications of this chat; a mention still sends one. */
function Bell({ chat }: { chat: ChatCard }) {
	const mute = useMuteChat(chat);
	const label = chat.muted ? "Turn notifications on" : "Turn notifications off";
	return (
		<Button
			aria-label={label}
			className="rounded-full"
			onClick={() =>
				mute.mutate({ id: chat.id, muted: !chat.muted, ref: chat.ref })
			}
			size="icon-lg"
			title={label}
			variant="ghost"
		>
			{chat.muted ? <BellOffIcon /> : <BellIcon />}
		</Button>
	);
}

const leaveText = ({ memberCount }: ChatCard, owner: boolean): string => {
	if (memberCount <= 1) {
		return "You are the last player here: the group and its messages are deleted.";
	}
	return owner
		? "You lose its messages. The player who has been here the longest becomes the owner."
		: "You lose its messages. To come back you need a new invite.";
};

export function GroupHeader({
	chat,
	rank,
}: {
	chat: ChatCard;
	/** What the viewer is in it. */
	rank: GroupChatRank;
}) {
	const [dialog, setDialog] = useState<GroupDialog | null>(null);
	const router = useRouter();
	const leave = useLeaveGroup(chat);
	const owner = chat.kind === "group" && rank === "owner";
	const close = () => setDialog(null);
	return (
		<>
			<HeaderBar chat={chat} onMembers={() => setDialog("members")}>
				<Bell chat={chat} />
				<LazyMenu
					popup={
						<GroupMenu
							chat={chat}
							onPick={setDialog}
							owner={owner}
							trigger={TRIGGER}
						/>
					}
					preload={preload}
					trigger={TRIGGER}
				/>
			</HeaderBar>
			{dialog === "members" ? (
				<MembersDialog
					chat={chat}
					onAdd={owner ? () => setDialog("add") : null}
					onClose={close}
				/>
			) : null}
			{dialog === "add" ? (
				<AddPlayersDialog chat={chat} onClose={close} />
			) : null}
			{dialog === "edit" ? (
				<EditGroupDialog chat={chat} onClose={close} />
			) : null}
			<ConfirmDialog
				confirmLabel="Leave"
				description={leaveText(chat, owner)}
				destructive
				onConfirm={() =>
					leave.mutate(undefined, {
						onSuccess: () => router.push("/messages"),
					})
				}
				onOpenChange={(open) => setDialog(open ? "leave" : null)}
				open={dialog === "leave"}
				title={`Leave ${chat.name}?`}
			/>
		</>
	);
}
