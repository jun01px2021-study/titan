"use client";

import { CornerLeftUpIcon, PanelLeftIcon } from "lucide-react";
import type { ComponentProps, ReactElement } from "react";

import { ActionMenu, type MenuAction } from "@/components/core/action-menu";

import type { PlaceItem } from "./place-row";
import type { PlaceSlot } from "./place-slots";

/** A main item another one can go under, and the spot there. */
export interface PlaceTarget {
	id: string;
	item: PlaceItem;
	slot: PlaceSlot;
}

export interface PlaceMoves {
	/** Another menu, at its end. */
	menus: readonly { slot: PlaceSlot; title: string }[];
	/** Out from under its main item; null for a main item. */
	out: PlaceSlot | null;
	under: readonly PlaceTarget[];
}

/**
 * The moves of a Customise row without dragging, for touch and keyboard: make
 * it a main item, or put it under another one. Mounted open on the first press
 * (core/lazy-menu.tsx); a bottom sheet on phones.
 */
export default function PlaceMenu({
	moves,
	onMove,
	title,
	trigger,
}: {
	moves: PlaceMoves;
	onMove: (slot: PlaceSlot) => void;
	title: string;
	trigger: ReactElement<ComponentProps<"button">>;
}) {
	const { menus, out, under } = moves;
	const actions: MenuAction[] = [
		...(out
			? [
					{
						icon: <CornerLeftUpIcon aria-hidden="true" />,
						id: "out",
						label: "Make main item",
						onSelect: () => onMove(out),
					},
				]
			: []),
		...menus.map((menu) => ({
			icon: <PanelLeftIcon aria-hidden="true" />,
			id: menu.slot.place,
			label: `Move to ${menu.title}`,
			onSelect: () => onMove(menu.slot),
		})),
		...under.map(({ id, item: { icon: Icon, title: name }, slot }, index) => ({
			heading: index === 0 ? "Move under…" : undefined,
			icon: Icon ? <Icon aria-hidden="true" className="size-4" /> : null,
			id: `under.${id}`,
			label: name,
			onSelect: () => onMove(slot),
		})),
	];
	return (
		<ActionMenu
			actions={actions}
			className="w-56"
			title={title}
			trigger={trigger}
		/>
	);
}
