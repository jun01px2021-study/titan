// Paint Cans (#1357), like TF2's paint. The owner spends one Paint Can on a
// name tag, title, trail or backbling copy they hold: the copy's `paint` (its
// can's key and colour spec, @hype/contracts/item-paint) replaces whatever
// paint it had.
// The Custom Paint Can takes the owner's own colour or gradient (`spec`).
// Removing the paint gives the copy its own colour back; the can stays used.
//
// A Paint Can is a tool item: the steps (ownership, one transaction for the
// can and the paint, the item history) are ./tool-items.ts. Every surface
// reads the paint from the copy: the inventory (./copy-marks.ts), worn name
// tags (./name-tags.ts), worn titles (../titles/equipped.ts) and the game's
// loadout section.
import {
	CUSTOM_PAINT_KEY,
	isPaintableItemType,
	paintCanKeyOf,
	paintFromCan,
	paintName,
} from "@hype/contracts/item-paint";

import { InventoryError } from "./errors";
import type { Id } from "./items";
import {
	applyTool,
	clearMark,
	type ToolItem,
	type ToolMarks,
	type ToolResult,
} from "./tool-items";

/** `InventoryItem.paint` as stored. */
export type StoredItemPaint = ToolMarks["paint"];

export interface ApplyPaintInput {
	/** The Paint Can copy to spend. */
	canId: Id;
	/** The copy to paint, of a paintable type. */
	itemId: Id;
	/** The colour of a Custom Paint Can: "RRGGBB" or a gradient spec. */
	spec?: string | null;
	/** Owner's SteamID64 (not read for the paint itself). */
	steamId?: string | null;
	userId: Id;
}

export interface RemovePaintInput {
	itemId: Id;
	steamId?: string | null;
	userId: Id;
}

export interface PaintResult {
	/** The painted (or unpainted) copy's `_id`. */
	itemId: string;
	message: string;
	/** The paint now on the copy, null after a removal. */
	paint: StoredItemPaint | null;
	/** Whether the copy is a title: the caller re-sends the game tag. */
	title: boolean;
}

const PAINT_CAN_TOOL: ToolItem<"paint", string | null> = {
	done: "painted",
	field: "paint",
	fits: isPaintableItemType,
	notMarked: () =>
		new InventoryError(409, "NOT_PAINTED", "This item has no paint to remove."),
	refusal: () =>
		new InventoryError(
			409,
			"NOT_PAINTABLE",
			"Only name tags, titles, trails and backblings can be painted."
		),
	use(can, spec, at) {
		const key = paintCanKeyOf(can);
		if (!key) {
			throw new InventoryError(
				400,
				"NOT_A_PAINT_CAN",
				"That item is not a Paint Can."
			);
		}
		const paint = paintFromCan(key, spec);
		if (!paint) {
			throw new InventoryError(
				400,
				"INVALID_PAINT",
				key === CUSTOM_PAINT_KEY
					? "Pick a colour (RRGGBB) or a gradient of 2 to 8 colours for the Custom Paint Can."
					: "This Paint Can's colour is unknown. Please tell staff."
			);
		}
		return {
			mark: { at, ...paint },
			message: `Painted ${paintName(paint)}.`,
		};
	},
};

const toResult = ({ mark, ...rest }: ToolResult<"paint">): PaintResult => ({
	...rest,
	paint: mark,
});

/**
 * Paint one of the owner's paintable items with one of their Paint Cans.
 * A copy that is already painted is painted over. The Custom Paint Can needs
 * `spec`; a preset can ignores it.
 */
export async function applyPaint(input: ApplyPaintInput): Promise<PaintResult> {
	const { canId, spec, ...ids } = input;
	return toResult(
		await applyTool(PAINT_CAN_TOOL, { ...ids, toolId: canId }, spec ?? null)
	);
}

/** Take the paint off one of the owner's copies. The can is not given back. */
export async function removePaint(
	input: RemovePaintInput
): Promise<PaintResult> {
	return toResult(
		await clearMark(
			PAINT_CAN_TOOL,
			input,
			"Paint removed. The item shows its own colour again."
		)
	);
}
