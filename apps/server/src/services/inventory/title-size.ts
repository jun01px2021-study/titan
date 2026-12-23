// The Title Resizer (#1676): a tool item (./tool-items.ts, like the Paint Cans)
// that sets the size of one title copy above its owner's head. The size is
// kept on the copy (`titleSize`, percent of the normal size) and read by the
// inventory (./copy-marks.ts), the loadout, and the worn title the game shows
// (../titles/equipped.ts). The limits are the shared ones of
// @hype/contracts/title-size; the plugin applies them again.
import {
	isResizableItemType,
	isTitleResizer,
	parseTitleSize,
	TITLE_SIZE_MAX,
	TITLE_SIZE_MIN,
	TITLE_SIZE_STEP,
} from "@hype/contracts/title-size";

import { InventoryError } from "./errors";
import {
	applyTool,
	clearMark,
	type ToolItem,
	type ToolResult,
	type UseToolInput,
} from "./tool-items";

export type TitleSizeChange = ToolResult<"titleSize">;

const TITLE_RESIZER_TOOL: ToolItem<"titleSize", number> = {
	done: "resized",
	field: "titleSize",
	fits: isResizableItemType,
	notMarked: () =>
		new InventoryError(
			409,
			"NOT_RESIZED",
			"This title already has its normal size."
		),
	refusal: () =>
		new InventoryError(409, "NOT_RESIZABLE", "Only titles can be resized."),
	use(tool, size, at) {
		if (!isTitleResizer(tool)) {
			throw new InventoryError(
				400,
				"NOT_A_TITLE_RESIZER",
				"That item is not a Title Resizer."
			);
		}
		const percent = parseTitleSize(size);
		if (percent === null) {
			throw new InventoryError(
				400,
				"INVALID_TITLE_SIZE",
				`Pick a size from ${TITLE_SIZE_MIN}% to ${TITLE_SIZE_MAX}% in steps of ${TITLE_SIZE_STEP}%. To go back to the normal size, reset the title instead: that is free.`
			);
		}
		return { mark: { at, percent }, message: `Title resized to ${percent}%.` };
	},
};

/** Spend one of the owner's Title Resizers on one of their titles. */
export const resizeTitle = (
	ids: UseToolInput,
	percent: number
): Promise<TitleSizeChange> => applyTool(TITLE_RESIZER_TOOL, ids, percent);

/** Give one of the owner's titles its normal size back. The tool stays used. */
export const resetTitleSize = (
	ids: Omit<UseToolInput, "toolId">
): Promise<TitleSizeChange> =>
	clearMark(
		TITLE_RESIZER_TOOL,
		ids,
		"Title size reset. It shows at its normal size again."
	);
