// The Naming Tag and the Description Tag (#1358): tool items (./tool-items.ts,
// like the Paint Cans and the Title Resizer) that write their owner's text on
// one copy: `customName` and `customText`. The lists and cards read them through
// ./copy-marks.ts. The limits and the word checks are the shared ones of
// @hype/contracts/item-tag-rules, so the form and the server never disagree.
import { itemTagProblem } from "@hype/contracts/item-tag-rules";
import {
	ITEM_TAGS,
	type ItemTagField,
	type ItemTagKind,
	isTaggableItemType,
	quoted,
} from "@hype/contracts/item-tags";
import { normalizeItemText } from "@hype/contracts/item-text-rules";

import { InventoryError } from "./errors";
import {
	applyTool,
	clearMark,
	type ToolItem,
	type ToolResult,
	type UseToolInput,
} from "./tool-items";

export type ItemTagChange = ToolResult<ItemTagField>;

const WORDS = {
	description: {
		done: "described",
		none: "This item has no description of yours.",
		removed: "Your description is gone from the item.",
		written: (text: string) => `The item now says ${quoted(text)}.`,
	},
	name: {
		done: "named",
		none: "This item already shows its own name.",
		removed: "The item shows its own name again.",
		written: (text: string) => `The item is now called ${quoted(text)}.`,
	},
} satisfies Record<ItemTagKind, object>;

const tagTool = (kind: ItemTagKind): ToolItem<ItemTagField, string> => ({
	done: WORDS[kind].done,
	field: ITEM_TAGS[kind].field,
	fits: isTaggableItemType,
	notMarked: () => new InventoryError(409, "NOT_TAGGED", WORDS[kind].none),
	refusal: () =>
		new InventoryError(
			409,
			"NOT_TAGGABLE",
			`A ${ITEM_TAGS[kind].type} cannot be used on this item.`
		),
	use(tool, input, at) {
		const { type } = ITEM_TAGS[kind];
		if (tool.type !== type) {
			throw new InventoryError(
				400,
				"NOT_AN_ITEM_TAG",
				`That item is not a ${type}.`
			);
		}
		const problem = itemTagProblem(kind, input);
		if (problem) {
			throw new InventoryError(400, "INVALID_ITEM_TAG", problem);
		}
		const text = normalizeItemText(input);
		return { mark: { at, text }, message: WORDS[kind].written(text) };
	},
});

const TOOLS: Record<ItemTagKind, ToolItem<ItemTagField, string>> = {
	description: tagTool("description"),
	name: tagTool("name"),
};

/** Spend one of the owner's tags to write `text` on one of their items. */
export const writeItemTag = (
	kind: ItemTagKind,
	ids: UseToolInput,
	text: string
): Promise<ItemTagChange> => applyTool(TOOLS[kind], ids, text);

/**
 * Take the owner's text off one of their items. The tag stays used. `also` is
 * what staff write with it (./item-tag-takedown.ts).
 */
export const clearItemTag = (
	kind: ItemTagKind,
	ids: Omit<UseToolInput, "toolId">,
	also?: Parameters<typeof clearMark>[3]
): Promise<ItemTagChange> =>
	clearMark(TOOLS[kind], ids, WORDS[kind].removed, also);
