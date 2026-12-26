"use client";

import { plainText } from "@hype/contracts/colour-codes";
import { unusualLine } from "@hype/contracts/unusual-effects";
import {
	Tooltip,
	TooltipContent,
	TooltipTrigger,
} from "@hype/ui/components/tooltip";
import { cn } from "@hype/ui/lib/utils";
import {
	LockIcon,
	PlusIcon,
	ShuffleIcon,
	TriangleAlertIcon,
} from "lucide-react";

import { ItemTile } from "@/components/items/item-tile";

import type { ShownSlot } from "./loadout-changes";
import type { ItemCopyDef, LoadoutSlotView } from "./types";

/** Shown wherever random slots have no favourite to pick from. */
export const emptyPoolWarning = (slots = 1) =>
	`No favourite items fit ${slots === 1 ? "this slot" : "these slots"}, favourite some first.`;
export const EMPTY_POOL_WARNING = emptyPoolWarning();

/** A random slot that stays empty in game (nothing it could roll). */
export const isEmptyRandom = (slot: LoadoutSlotView) =>
	slot.random && slot.poolSize === 0;

/** "Unique Fire Trail", with the effect of an Unusual copy after it. */
const itemText = (item: ItemCopyDef): string => {
	const name = `${item.quality} ${plainText(item.name)}`;
	return item.unusual ? `${name}, ${unusualLine(item.unusual)}` : name;
};

/** Accessible name and tooltip title of a slot tile. */
export function slotText(slot: LoadoutSlotView): string {
	if (slot.random) {
		const rolled = slot.rolled ? itemText(slot.rolled) : "nothing yet";
		return `${slot.label}: Random Item (now ${rolled})`;
	}
	if (slot.item) {
		return `${slot.label}: ${itemText(slot.item)}`;
	}
	return `${slot.label} (empty)`;
}

/** One line under a group naming its random slots that cannot roll anything. */
export function EmptyPoolNote({ slots }: { slots: LoadoutSlotView[] }) {
	const empty = slots.filter(isEmptyRandom);
	if (empty.length === 0) {
		return null;
	}
	return (
		<p className="mt-2 text-warning text-xs" role="status">
			{empty.map((s) => s.label).join(", ")}: {emptyPoolWarning(empty.length)}
		</p>
	);
}

function RandomHint({ slot }: { slot: LoadoutSlotView }) {
	if (isEmptyRandom(slot)) {
		return <p className="mt-1 text-warning text-xs">{EMPTY_POOL_WARNING}</p>;
	}
	const count = slot.poolSize ?? 0;
	return (
		<p className="mt-1 text-muted-foreground text-xs">
			Picks one of your {count} favourite {count === 1 ? "item" : "items"} that
			fit, again every time you connect.
		</p>
	);
}

/** The item a slot shows: its own, or what its random pick is now. */
export const slotItem = (slot: LoadoutSlotView) =>
	slot.random ? slot.rolled : slot.item;

/** The mark of a slot that shows no item. */
export function EmptySlotMark({ slot }: { slot: LoadoutSlotView }) {
	if (isEmptyRandom(slot)) {
		return <TriangleAlertIcon className="size-6 text-warning" />;
	}
	if (slot.random) {
		return <ShuffleIcon className="size-6 text-muted-foreground" />;
	}
	return <PlusIcon className="size-5 text-muted-foreground" />;
}

/** A slot without an item: the tooltip says what it is. */
function EmptySlotTile({
	label,
	slot,
	onClick,
}: {
	label: string;
	slot: LoadoutSlotView;
	onClick: () => void;
}) {
	return (
		<Tooltip>
			<TooltipTrigger
				render={
					<button
						aria-label={label}
						className={cn(
							"flex size-20 items-center justify-center rounded-[13px] border-2 border-dashed hover:bg-muted",
							isEmptyRandom(slot)
								? "border-warning/70 bg-warning/5"
								: "border-border"
						)}
						onClick={onClick}
						type="button"
					/>
				}
			>
				<EmptySlotMark slot={slot} />
			</TooltipTrigger>
			<TooltipContent className="max-w-64">
				<p className="font-medium">{label}</p>
				{slot.random ? <RandomHint slot={slot} /> : null}
			</TooltipContent>
		</Tooltip>
	);
}

/** One in-game loadout slot: its item, its current random roll, or empty. */
export function SlotTile({
	locked = false,
	slot,
	onClick,
}: {
	/** A shuffle leaves it alone (#2024). */
	locked?: boolean;
	slot: ShownSlot;
	onClick: () => void;
}) {
	const shown = slotItem(slot);
	const label = [
		slotText(slot),
		slot.shared ? "for all classes" : "",
		locked ? "locked" : "",
	]
		.filter(Boolean)
		.join(", ");
	return (
		<div
			className={cn(
				"flex w-20 flex-col items-center gap-1",
				slot.shared && "opacity-60 focus-within:opacity-100 hover:opacity-100"
			)}
		>
			{shown ? (
				<ItemTile
					badge={
						slot.random ? (
							<span className="absolute top-1 right-1 rounded-full bg-background/90 p-0.5 shadow-sm">
								<ShuffleIcon aria-hidden className="size-3" />
							</span>
						) : null
					}
					extra={slot.random ? <RandomHint slot={slot} /> : null}
					item={shown}
					label={label}
					onClick={onClick}
				/>
			) : (
				<EmptySlotTile label={label} onClick={onClick} slot={slot} />
			)}
			<span
				className={cn(
					"line-clamp-2 w-full text-balance break-words text-center text-[11px] leading-tight",
					isEmptyRandom(slot) ? "text-warning" : "text-muted-foreground"
				)}
			>
				{locked ? (
					<LockIcon aria-hidden className="mr-0.5 inline size-3 align-[-1px]" />
				) : null}
				{slot.label}
			</span>
		</div>
	);
}
