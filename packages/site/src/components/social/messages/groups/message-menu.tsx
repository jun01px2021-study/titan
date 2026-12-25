"use client";

import { CheckCheckIcon, FlagIcon, Trash2Icon } from "lucide-react";
import type { ComponentProps, ReactElement } from "react";

import { ActionMenu, type MenuAction } from "@/components/core/action-menu";

import type { ChatMessageView } from "./group-queries";
import type { MessageTask } from "./message-tasks";

/**
 * The menu of one message in a guild or group chat. Mounted open on the first
 * press (core/lazy-menu.tsx); a bottom sheet on phones.
 */
export default function MessageMenu({
	message: { canRemove, mine },
	onPick,
	trigger,
}: {
	message: ChatMessageView;
	onPick: (task: MessageTask) => void;
	trigger: ReactElement<ComponentProps<"button">>;
}) {
	const actions: MenuAction[] = [
		mine
			? {
					icon: <CheckCheckIcon aria-hidden="true" />,
					id: "reads",
					label: "Read by",
					onSelect: () => onPick("reads"),
				}
			: {
					icon: <FlagIcon aria-hidden="true" />,
					id: "report",
					label: "Report",
					onSelect: () => onPick("report"),
				},
		...(canRemove
			? [
					{
						destructive: true,
						icon: <Trash2Icon aria-hidden="true" />,
						id: "remove",
						label: "Remove for everyone",
						onSelect: () => onPick("remove"),
					},
				]
			: []),
	];
	return <ActionMenu actions={actions} title="Message" trigger={trigger} />;
}
