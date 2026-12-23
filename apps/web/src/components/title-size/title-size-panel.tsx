"use client";

// The Title Resizer in the inspect view (#1676): one you own opens the picker,
// and a resized title says its size ("Title Size: 125%") with a way for its
// owner to go back to the normal size.
import type { InventoryRow } from "@hype/contracts/inventory";
import {
	isTitleResizer,
	TITLE_SIZE_MAX,
	TITLE_SIZE_MIN,
	titleSizeLine,
} from "@hype/contracts/title-size";
import { ScalingIcon } from "lucide-react";
import { useState } from "react";

import { shownWords } from "@/components/paint/paint-look";
import { ToolCard, ToolMarkLine } from "@/components/tool-items/tool-cards";

import { resetTitleSize } from "./title-size-api";
import { TitleSizePicker } from "./title-size-picker";

function ResizerCard({
	item,
	onDone,
}: {
	item: InventoryRow;
	onDone: () => void;
}) {
	const [open, setOpen] = useState(false);
	return (
		<ToolCard
			icon={<ScalingIcon aria-hidden className="size-6 shrink-0" />}
			name={`Any size from ${TITLE_SIZE_MIN}% to ${TITLE_SIZE_MAX}%`}
			onUse={() => setOpen(true)}
			text="Makes one of your titles bigger or smaller above your head in game."
			use={
				<>
					<ScalingIcon />
					Use Title Resizer
				</>
			}
		>
			<TitleSizePicker
				onDone={onDone}
				onOpenChange={setOpen}
				open={open}
				tool={item}
			/>
		</ToolCard>
	);
}

/**
 * What the inspect view shows for title sizes: the Use card of a Title Resizer
 * you own, or the size of a resized title (Reset for its owner). Nothing for
 * every other item.
 */
export function TitleSizePanel({
	item,
	owned,
	onDone,
}: {
	item: InventoryRow;
	/** The viewer owns this copy (the inspect view has actions). */
	owned: boolean;
	onDone: () => void;
}) {
	if (isTitleResizer(item)) {
		return owned ? <ResizerCard item={item} onDone={onDone} /> : null;
	}
	if (!item.titleSize) {
		return null;
	}
	return (
		<ToolMarkLine
			done={`${shownWords(item.name)} shows at its normal size again.`}
			hold="Hold to reset size"
			icon={<ScalingIcon aria-hidden className="size-4 shrink-0" />}
			line={titleSizeLine(item.titleSize.percent)}
			onDone={onDone}
			owned={owned}
			undo={() => resetTitleSize(item.id)}
		/>
	);
}
