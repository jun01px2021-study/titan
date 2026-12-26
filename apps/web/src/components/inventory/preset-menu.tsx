"use client";

import {
	ArrowDownUpIcon,
	ArrowLeftIcon,
	ArrowRightIcon,
	CopyIcon,
	CopyPlusIcon,
	EraserIcon,
	PencilIcon,
	Trash2Icon,
} from "lucide-react";
import type { ComponentProps } from "react";

import { ActionMenu } from "@/components/core/action-menu";

export type PresetDialog = "copy" | "list" | "settings" | "shuffle";

/** What can be done with the preset on screen (#2024). Clear and Delete work
 * at once: both can be taken back. */
export function PresetMenu({
	busy,
	first,
	last,
	onClear,
	onDelete,
	onDuplicate,
	onMove,
	onOpen,
	title,
	trigger,
}: {
	/** A change that has to end before the next one. */
	busy: boolean;
	first: boolean;
	last: boolean;
	onClear: () => void;
	onDelete: () => void;
	onDuplicate: () => void;
	onMove: (by: -1 | 1) => void;
	onOpen: (dialog: PresetDialog) => void;
	title: string;
	trigger: ComponentProps<typeof ActionMenu>["trigger"];
}) {
	return (
		<ActionMenu
			actions={[
				{
					icon: <PencilIcon />,
					id: "settings",
					label: "Name and classes",
					onSelect: () => onOpen("settings"),
				},
				{
					disabled: busy,
					icon: <CopyPlusIcon />,
					id: "duplicate",
					label: "Duplicate",
					onSelect: onDuplicate,
				},
				{
					icon: <CopyIcon />,
					id: "copy",
					label: "Copy to",
					onSelect: () => onOpen("copy"),
				},
				{
					disabled: first,
					icon: <ArrowLeftIcon />,
					id: "left",
					label: "Move left",
					onSelect: () => onMove(-1),
					section: true,
				},
				{
					disabled: last,
					icon: <ArrowRightIcon />,
					id: "right",
					label: "Move right",
					onSelect: () => onMove(1),
				},
				{
					icon: <ArrowDownUpIcon />,
					id: "list",
					label: "All presets",
					onSelect: () => onOpen("list"),
				},
				{
					disabled: busy,
					icon: <EraserIcon />,
					id: "clear",
					label: "Clear",
					onSelect: onClear,
					section: true,
				},
				{
					destructive: true,
					disabled: busy || (first && last),
					icon: <Trash2Icon />,
					id: "delete",
					label: "Delete",
					onSelect: onDelete,
				},
			]}
			title={title}
			trigger={trigger}
		/>
	);
}
