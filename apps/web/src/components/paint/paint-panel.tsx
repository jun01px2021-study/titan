"use client";

// Paint Cans in the inspect view (#1357): a Paint Can you own opens the
// picker, and a painted name tag or title says its paint ("Paint Color:
// Aurora", like TF2) with a way for its owner to take the paint off.
import { paintLine } from "@hype/contracts/item-paint";
import { Button } from "@hype/ui/components/button";
import { useMutation } from "@tanstack/react-query";
import { PaintbrushIcon } from "lucide-react";
import { useState } from "react";

import { HoldButton } from "@/components/core/micro/hold-button";
import {
	toastError,
	useInvalidateInventory,
} from "@/components/inventory/hooks";
import type { InventoryRow } from "@/components/inventory/types";
import { toast } from "@/lib/toast";

import { removePaint } from "./paint-api";
import {
	type CanLook,
	canLookOf,
	isCustomCan,
	shownWords,
	takesPaint,
} from "./paint-look";
import { PaintPicker } from "./paint-picker";
import { PaintSwatch } from "./paint-swatch";

/** The can's card: its paint, what it does, and Use. */
function CanCard({
	item,
	look,
	onDone,
}: {
	item: InventoryRow;
	look: CanLook;
	onDone: () => void;
}) {
	const [open, setOpen] = useState(false);
	const custom = isCustomCan(look);
	return (
		<div className="flex flex-wrap items-center gap-3 rounded-lg bg-tint p-3">
			<PaintSwatch className="size-9 rounded-md" spec={look.spec} />
			<div className="min-w-0 flex-1">
				<p className="font-medium text-sm">
					{custom ? "Any colour or gradient" : look.name}
				</p>
				<p className="text-muted-foreground text-xs">
					{custom
						? "Pick one colour, or colours that flow or pulse, then paint a name tag or title with it."
						: "Paints one of your name tags or titles in this colour."}
				</p>
			</div>
			<Button className="max-sm:w-full" onClick={() => setOpen(true)} size="sm">
				<PaintbrushIcon />
				Use Paint Can
			</Button>
			<PaintPicker
				can={item}
				look={look}
				onDone={onDone}
				onOpenChange={setOpen}
				open={open}
			/>
		</div>
	);
}

/** A painted copy's paint, and taking it off for its owner. */
function PaintedLine({
	item,
	owned,
	onDone,
}: {
	item: InventoryRow & { paint: NonNullable<InventoryRow["paint"]> };
	owned: boolean;
	onDone: () => void;
}) {
	const invalidate = useInvalidateInventory();
	const remove = useMutation({
		mutationFn: () => removePaint(item.id),
		onError: toastError,
		onSuccess: () => {
			toast.success(`${shownWords(item.name)} shows its own colour again.`);
			onDone();
			invalidate();
		},
	});
	return (
		<div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg bg-tint px-3 py-2.5">
			<p className="flex min-w-0 flex-1 items-center gap-2 text-sm">
				<PaintSwatch className="size-4" spec={item.paint.spec} />
				<span className="truncate">{paintLine(item.paint)}</span>
			</p>
			{owned ? (
				<HoldButton
					disabled={remove.isPending}
					onConfirm={() => remove.mutate()}
					size="sm"
					variant="ghost"
				>
					Hold to remove paint
				</HoldButton>
			) : null}
		</div>
	);
}

/**
 * What the inspect view shows for paint: the Use card of a Paint Can you own,
 * or the paint of a painted name tag or title (Remove for its owner).
 * Nothing for every other item.
 */
export function PaintPanel({
	item,
	owned,
	onDone,
}: {
	item: InventoryRow;
	/** The viewer owns this copy (the inspect view has actions). */
	owned: boolean;
	onDone: () => void;
}) {
	const look = canLookOf(item);
	if (look) {
		return owned ? <CanCard item={item} look={look} onDone={onDone} /> : null;
	}
	const { paint } = item;
	if (paint && takesPaint(item.type)) {
		return (
			<PaintedLine item={{ ...item, paint }} onDone={onDone} owned={owned} />
		);
	}
	return null;
}
