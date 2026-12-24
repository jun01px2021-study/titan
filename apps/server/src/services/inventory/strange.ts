// Strange items (#1358, #316): the two tools that change a copy's kill count
// (./tool-items.ts). A Strangifier starts the count at 0; a Strange Count
// Transfer Tool moves all kills of one Strange copy to another copy of the same
// item. Kills are added by ../game/maps/strange-kills.ts. All of them write the
// copy inside a transaction, so two at once never lose or double a kill.
import {
	isStrangeableItemType,
	STRANGE_TOOLS,
	type StrangeToolKind,
} from "@hype/contracts/strange-tools";
import { InventoryItemModel } from "@hype/db";

import { InventoryError } from "./errors";
import { type Id, loadOwned, type StoreItemDoc } from "./items";
import {
	applyTool,
	type ToolItem,
	type ToolResult,
	type UseToolInput,
} from "./tool-items";
import { assertNotWrapped } from "./wrapped";

export type StrangeChange = ToolResult<"strange">;

const notStrange = () =>
	new InventoryError(
		409,
		"NOT_STRANGE",
		"Both copies must be Strange. Use a Strangifier on the other one first."
	);

function assertTool(tool: StoreItemDoc, kind: StrangeToolKind): void {
	const { type } = STRANGE_TOOLS[kind];
	if (tool.type !== type) {
		throw new InventoryError(
			400,
			"NOT_A_STRANGE_TOOL",
			`That item is not a ${type}.`
		);
	}
}

const shared = {
	field: "strange",
	fits: isStrangeableItemType,
	notMarked: notStrange,
	refusal: () =>
		new InventoryError(
			409,
			"NOT_STRANGEABLE",
			"Only an item you can equip and keep can be Strange."
		),
} as const;

const STRANGIFIER: ToolItem<"strange", null> = {
	...shared,
	done: "made Strange",
	use(tool, _input, at, { target }) {
		assertTool(tool, "strangifier");
		if (target.strange) {
			// A second one would set the count back to 0.
			throw new InventoryError(
				409,
				"ALREADY_STRANGE",
				"This item is Strange already."
			);
		}
		return {
			mark: { at, kills: 0 },
			message: "The item is Strange now. Equip it to count your kills.",
		};
	},
};

const TRANSFER: ToolItem<"strange", { fromId: Id }> = {
	...shared,
	done: "given a kill count",
	async use(tool, { fromId }, _at, { owner, session, target }) {
		assertTool(tool, "transfer");
		const { row: from } = await loadOwned(owner, fromId, session);
		if (
			String(from._id) === String(target._id) ||
			String(from.itemId) !== String(target.itemId)
		) {
			throw new InventoryError(
				409,
				"NOT_THE_SAME_ITEM",
				"Pick two copies of the same item."
			);
		}
		assertNotWrapped(from, "used");
		if (!(from.strange && target.strange)) {
			throw notStrange();
		}
		const { kills } = from.strange;
		if (kills < 1) {
			throw new InventoryError(
				409,
				"NO_KILLS_TO_MOVE",
				"That copy has no kills to move yet."
			);
		}
		// Kills counted meanwhile change this row too: then one of the two
		// transactions starts again and reads the new count.
		await InventoryItemModel.updateOne(
			{ _id: from._id, userId: owner.userId },
			{ $set: { "strange.kills": 0 } },
			{ session }
		);
		return {
			mark: { at: target.strange.at, kills: target.strange.kills + kills },
			message: "The kills are on the other copy now.",
		};
	},
};

/** Spend one of the owner's Strangifiers to make one of their items Strange. */
export const makeStrange = (ids: UseToolInput): Promise<StrangeChange> =>
	applyTool(STRANGIFIER, ids, null);

/** Move all kills of `fromId` to `itemId`, both the owner's, with one tool. */
export const moveStrangeKills = (
	ids: UseToolInput,
	fromId: Id
): Promise<StrangeChange> => applyTool(TRANSFER, ids, { fromId });
