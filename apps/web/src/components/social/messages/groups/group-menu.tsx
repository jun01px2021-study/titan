"use client";

import {
	LogOutIcon,
	PencilIcon,
	ShieldIcon,
	UserPlusIcon,
	UsersIcon,
} from "lucide-react";
import type { ComponentProps, ReactElement } from "react";

import { ActionMenu, type MenuAction } from "@/components/core/action-menu";

import type { GroupDialog } from "./group-header";
import type { ChatCard } from "./group-queries";

/**
 * The menu of a guild or group chat. Mounted open on the first press
 * (core/lazy-menu.tsx); a bottom sheet on phones.
 */
export default function GroupMenu({
	chat: { guild },
	onPick,
	owner,
	trigger,
}: {
	chat: ChatCard;
	onPick: (dialog: GroupDialog) => void;
	/** The viewer owns the group. */
	owner: boolean;
	trigger: ReactElement<ComponentProps<"button">>;
}) {
	const members: MenuAction = {
		icon: <UsersIcon aria-hidden="true" />,
		id: "members",
		label: "Players",
		onSelect: () => onPick("members"),
	};
	const actions: MenuAction[] = guild
		? [
				members,
				{
					href: `/guilds/${encodeURIComponent(guild.tag)}`,
					icon: <ShieldIcon aria-hidden="true" />,
					id: "guild",
					label: "Guild page",
				},
			]
		: [
				members,
				...(owner
					? [
							{
								icon: <UserPlusIcon aria-hidden="true" />,
								id: "add",
								label: "Add players",
								onSelect: () => onPick("add"),
							},
						]
					: []),
				{
					icon: <PencilIcon aria-hidden="true" />,
					id: "edit",
					label: "Name and picture",
					onSelect: () => onPick("edit"),
				},
				{
					destructive: true,
					icon: <LogOutIcon aria-hidden="true" />,
					id: "leave",
					label: "Leave group",
					onSelect: () => onPick("leave"),
					section: true,
				},
			];
	return (
		<ActionMenu
			actions={actions}
			title={guild ? "Guild chat" : "Group"}
			trigger={trigger}
		/>
	);
}
