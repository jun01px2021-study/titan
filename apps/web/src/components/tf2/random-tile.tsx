// How a random slot of a TF2 loadout looks (#2285), wherever loadouts show:
// the same mark as a random Titan slot, a tile for the time before the game
// picked one, and a line with how many items it picks from.

import { cn } from "@hype/ui/lib/utils";
import { ShuffleIcon, TriangleAlertIcon } from "lucide-react";

import { Tf2EmptyTile } from "@/components/items/tf2-item-tile";

import { type RandomView, randomNote } from "./random-slots";

/** What a random slot with nothing picked yet is called. */
export const NO_ROLL = { name: "Random", says: "a random item" };

/** The mark in the corner of a random slot's tile. */
export function RandomBadge() {
	return (
		<span className="absolute top-1 right-1 rounded-full bg-background/90 p-0.5 shadow-sm">
			<ShuffleIcon aria-hidden className="size-3" />
		</span>
	);
}

/** A random slot before the game picked its first item. */
export function RandomTile({ small = false }: { small?: boolean }) {
	return (
		<Tf2EmptyTile>
			<ShuffleIcon aria-hidden className={small ? "size-3.5" : "size-5"} />
		</Tf2EmptyTile>
	);
}

/** How many items the slot picks from, or why it gives the normal one. */
export function RandomNote({
	className,
	view,
}: {
	className?: string;
	view: RandomView;
}) {
	return (
		<span
			className={cn(
				"flex items-start gap-1 text-[11px] leading-tight",
				view.problem ? "text-warning" : "text-muted-foreground",
				className
			)}
		>
			{view.problem ? (
				<TriangleAlertIcon aria-hidden className="size-3 shrink-0" />
			) : null}
			{randomNote(view)}
		</span>
	);
}
