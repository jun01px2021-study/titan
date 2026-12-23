"use client";

// Paint Cans in the inspect view (#1357): a Paint Can you own opens the
// picker, and a painted name tag or title says its paint ("Paint Color:
// Aurora", like TF2) with a way for its owner to take the paint off.
import { paintLine } from "@hype/contracts/item-paint";
import { PaintbrushIcon } from "lucide-react";
import { useState } from "react";

import type { InventoryRow } from "@/components/inventory/types";
import { ToolCard, ToolMarkLine } from "@/components/tool-items/tool-cards";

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
		<ToolCard
			icon={<PaintSwatch className="size-9 rounded-md" spec={look.spec} />}
			name={custom ? "Any colour or gradient" : look.name}
			onUse={() => setOpen(true)}
			text={
				custom
					? "Pick one colour, or colours that flow or pulse, then paint a name tag or title with it."
					: "Paints one of your name tags or titles in this colour."
			}
			use={
				<>
					<PaintbrushIcon />
					Use Paint Can
				</>
			}
		>
			<PaintPicker
				can={item}
				look={look}
				onDone={onDone}
				onOpenChange={setOpen}
				open={open}
			/>
		</ToolCard>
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
			<ToolMarkLine
				done={`${shownWords(item.name)} shows its own colour again.`}
				hold="Hold to remove paint"
				icon={<PaintSwatch className="size-4" spec={paint.spec} />}
				line={paintLine(paint)}
				onDone={onDone}
				owned={owned}
				undo={() => removePaint(item.id)}
			/>
		);
	}
	return null;
}
