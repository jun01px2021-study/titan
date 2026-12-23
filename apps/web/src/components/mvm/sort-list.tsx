"use client";

// A column of cards put in order by a grip (#1303): the drag, the landing line
// and the words a screen reader hears.

import { cn } from "@hype/ui/lib/utils";
import { type ComponentProps, type ReactNode, useRef, useState } from "react";

import { useRowDrag } from "@/hooks/use-row-drag";
import { moveGroup } from "@/lib/mvm/arrange";
import type { PieceKind } from "@/lib/mvm/clipboard";
import { moveItem } from "@/lib/mvm/reorder";

import type { Grip } from "./list-actions";
import { PieceProvider, pieceAttribute } from "./piece";

export interface SortTools {
	index: number;
	onGrab: ComponentProps<typeof Grip>["onPointerDown"];
	onMove: (to: number) => void;
}

export function SortList<T extends { id: string }>({
	card,
	group,
	items,
	kind,
	onOrder,
	what,
}: {
	card: (item: T, tools: SortTools) => ReactNode;
	/** Items that move together when one of them does. */
	group?: ReadonlySet<string>;
	items: readonly T[];
	kind: PieceKind;
	onOrder: (items: T[]) => void;
	/** What is moved, for the announcement: "Squad". */
	what: string;
}) {
	const list = useRef<HTMLUListElement>(null);
	const [said, setSaid] = useState("");
	const move = (from: number, to: number) => {
		if (group && group.size > 1 && group.has(items[from]?.id ?? "")) {
			onOrder(moveGroup(items, group, from, to));
			setSaid(`Moved ${group.size} together.`);
			return;
		}
		onOrder(moveItem(items, from, to));
		setSaid(`${what} ${from + 1} is now number ${to + 1}.`);
	};
	const { drag, start } = useRowDrag(
		list,
		items.map((item) => item.id),
		(id, to) =>
			move(
				items.findIndex((item) => item.id === id),
				to
			)
	);
	return (
		<div className="min-w-0">
			<p className="sr-only" role="status">
				{said}
			</p>
			<ul className="relative grid gap-2" ref={list}>
				{items.map((item, index) => {
					const held = drag?.id === item.id;
					return (
						<li
							{...pieceAttribute(kind, item.id)}
							className={cn(
								"min-w-0 scroll-my-28",
								held && "relative z-10 opacity-90"
							)}
							data-row=""
							key={item.id}
							style={
								held ? { transform: `translateY(${drag.dy}px)` } : undefined
							}
						>
							<PieceProvider id={item.id} kind={kind}>
								{card(item, {
									index,
									onGrab: start(item.id),
									onMove: (to) => move(index, to),
								})}
							</PieceProvider>
						</li>
					);
				})}
				{typeof drag?.line === "number" ? (
					<li
						aria-hidden
						className="pointer-events-none absolute inset-x-2 z-20 h-0.5 -translate-y-1/2 rounded-full bg-brand"
						style={{ top: drag.line }}
					/>
				) : null}
			</ul>
		</div>
	);
}
