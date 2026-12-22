"use client";

// Putting a list in order (#1303): a grip to drag or to move with the arrow
// keys, and buttons that do the same for anyone who does neither.

import { Button } from "@hype/ui/components/button";
import {
	ArrowDownIcon,
	ArrowLeftIcon,
	ArrowRightIcon,
	ArrowUpIcon,
	CopyIcon,
	GripVerticalIcon,
	Trash2Icon,
} from "lucide-react";
import type { KeyboardEvent, PointerEvent } from "react";

import { keyPlace } from "@/lib/mvm/reorder";

import { TOUCH_ICON } from "./fields";

export function Grip({
	at,
	count,
	label,
	onMove,
	onPointerDown,
}: {
	at: number;
	count: number;
	label: string;
	onMove: (to: number) => void;
	onPointerDown: (event: PointerEvent<HTMLElement>) => void;
}) {
	const onKeyDown = (event: KeyboardEvent) => {
		const to = keyPlace(event.key, at, count);
		if (to !== null) {
			event.preventDefault();
			event.stopPropagation();
			onMove(to);
		}
	};
	return (
		<Button
			aria-label={`Move ${label}: drag, or use the arrow keys`}
			className={`cursor-grab touch-none active:cursor-grabbing ${TOUCH_ICON}`}
			data-sheet-nodrag=""
			onKeyDown={onKeyDown}
			onPointerDown={onPointerDown}
			size="icon-sm"
			variant="ghost"
		>
			<GripVerticalIcon />
		</Button>
	);
}

/** Move, duplicate and delete for one item of a list. */
export function ListActions({
	axis = "column",
	count,
	index,
	label,
	onDuplicate,
	onMove,
	onRemove,
}: {
	/** The way the list runs: a wave strip is a row. */
	axis?: "column" | "row";
	count: number;
	index: number;
	label: string;
	onDuplicate: () => void;
	onMove: (to: number) => void;
	onRemove: () => void;
}) {
	const row = axis === "row";
	const Back = row ? ArrowLeftIcon : ArrowUpIcon;
	const On = row ? ArrowRightIcon : ArrowDownIcon;
	const button = {
		className: TOUCH_ICON,
		size: "icon-sm",
		variant: "ghost",
	} as const;
	return (
		<div className="flex shrink-0 items-center gap-0.5">
			<Button
				{...button}
				aria-label={`Move ${label} ${row ? "left" : "up"}`}
				disabled={index === 0}
				onClick={() => onMove(index - 1)}
			>
				<Back />
			</Button>
			<Button
				{...button}
				aria-label={`Move ${label} ${row ? "right" : "down"}`}
				disabled={index === count - 1}
				onClick={() => onMove(index + 1)}
			>
				<On />
			</Button>
			<Button
				{...button}
				aria-label={`Duplicate ${label}`}
				onClick={onDuplicate}
			>
				<CopyIcon />
			</Button>
			<Button {...button} aria-label={`Delete ${label}`} onClick={onRemove}>
				<Trash2Icon />
			</Button>
		</div>
	);
}
