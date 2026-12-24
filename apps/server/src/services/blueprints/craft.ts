// One craft (#1658): the picked copies end and the result starts in the same
// transaction, or nothing changes. The picks are checked again in there with
// the rules the page uses (@hype/contracts/blueprint-rules), against the
// inventory as it is at that moment.
import {
	type Picks,
	resultTradable,
	slotsOf,
	validatePicks,
} from "@hype/contracts/blueprint-rules";
import {
	type Blueprint,
	CRAFT_INPUTS_CHANGED,
	type CraftingState,
	type CraftRecord,
	type CraftRequest,
	type CraftResponse,
	type CraftViewer,
} from "@hype/contracts/blueprints";
import { BlueprintCraftModel, type mongoose } from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { storeCatalog } from "../inventory/catalog-cache";
import { InventoryError } from "../inventory/errors";
import { endCopies } from "../inventory/item-gateway";
import { grantItems, type Id, type Owner } from "../inventory/items";
import { pruneLoadout } from "../inventory/loadout";
import { NOT_WRAPPED } from "../inventory/wrapped";
import { latestHold } from "../market/item-hold";
import { craftCopies } from "./inventory";
import { craftItemDef, listBlueprints, recipeName } from "./recipes";

/** How many of a player's crafts "Your last crafts" shows. */
const HISTORY_MAX = 10;

const inputsChanged = () =>
	new InventoryError(
		409,
		CRAFT_INPUTS_CHANGED,
		"Some of these items can no longer be used. Nothing was crafted; check your picks and try again."
	);

interface CraftDoc {
	_id: mongoose.Types.ObjectId;
	blueprintId: string;
	destroyed: Id[];
	itemId: Id;
	quantity: number;
}

/** The crafts as the page shows them; one of a deleted item is left out. */
async function recordsOf(crafts: readonly CraftDoc[]): Promise<CraftRecord[]> {
	const catalog = await storeCatalog(
		crafts.flatMap((craft) => [craft.itemId, ...craft.destroyed].map(String))
	);
	const defOf = (id: Id) => {
		const item = catalog.get(String(id));
		return item ? [craftItemDef(item)] : [];
	};
	return crafts.flatMap((craft) => {
		const [result] = defOf(craft.itemId);
		return result
			? [
					{
						blueprintId: craft.blueprintId,
						blueprintName: recipeName(craft.blueprintId) ?? result.name,
						craftedAt: craft._id.getTimestamp().toISOString(),
						destroyed: craft.destroyed.flatMap(defOf),
						id: String(craft._id),
						quantity: craft.quantity,
						result,
						// An item that can not be traded never goes in (./inventory.ts).
						tradable: true,
					},
				]
			: [];
	});
}

/** What the Blueprints page needs of a signed-in player. */
export async function craftingState(
	viewer: CraftViewer
): Promise<CraftingState> {
	const [copies, crafts] = await Promise.all([
		craftCopies(viewer.userId),
		BlueprintCraftModel.find({ userId: viewer.userId })
			.sort({ _id: -1 })
			.limit(HISTORY_MAX)
			.lean<CraftDoc[]>(),
	]);
	return {
		// No recipe has a daily limit.
		craftedToday: {},
		history: await recordsOf(crafts),
		inventory: copies.map(({ item }) => item),
		viewer,
	};
}

async function craftIn(
	session: mongoose.ClientSession,
	owner: Owner,
	blueprint: Blueprint,
	inputs: CraftRequest["inputs"]
) {
	const { output } = blueprint;
	if (output.kind !== "fixed") {
		throw new Error(`blueprint ${blueprint.id}: only fixed results are made`);
	}
	const copies = await craftCopies(owner.userId, session);
	const byId = new Map(copies.map((copy) => [copy.item.id, copy]));
	const used = slotsOf(blueprint).flatMap(({ key }) => {
		const copy = byId.get(inputs[key] ?? "");
		return copy ? [{ ...copy, key }] : [];
	});
	const picks: Picks = Object.fromEntries(
		used.map(({ item, key }) => [key, item])
	);
	const items = used.map(({ item }) => item);
	const { ok } = validatePicks(blueprint, picks, items);
	if (!(ok && resultTradable(items))) {
		throw inputsChanged();
	}
	const [craft] = await BlueprintCraftModel.create(
		[
			{
				blueprintId: blueprint.id,
				destroyed: items.map(({ itemId }) => itemId),
				itemId: output.item.itemId,
				quantity: output.quantity,
				userId: owner.userId,
			},
		],
		{ session }
	);
	if (!craft) {
		throw new Error("the craft was not saved");
	}
	const ref = { id: craft._id, type: "BlueprintCraft" };
	const ended = await endCopies(
		owner.userId,
		items.map(({ id }) => id),
		{ event: "used", ref, via: "craft" },
		session,
		{ favourite: { $ne: true }, ...NOT_WRAPPED }
	);
	if (ended.length !== items.length) {
		throw inputsChanged();
	}
	await pruneLoadout(owner.userId, {
		itemIds: items.map(({ itemId }) => itemId),
		session,
	});
	const [inventoryId] = await grantItems(
		owner,
		output.item.itemId,
		output.quantity,
		session,
		{
			cause: { activity: "blueprint", origin: "craft", ref },
			heldUntil: latestHold(used),
		}
	);
	return { craft: craft.toObject<CraftDoc>(), inventoryId };
}

/** Craft a blueprint from the picked copies (inventory ids by slot key). */
export async function craftBlueprint(
	owner: Owner,
	{ blueprintId, inputs }: CraftRequest
): Promise<CraftResponse> {
	const blueprint = (await listBlueprints()).find(
		({ id }) => id === blueprintId
	);
	if (!blueprint) {
		throw new InventoryError(
			404,
			"BLUEPRINT_NOT_FOUND",
			"This blueprint does not exist."
		);
	}
	const { craft, inventoryId } = await withTransaction((session) =>
		craftIn(session, owner, blueprint, inputs)
	);
	const [record] = await recordsOf([craft]);
	if (!record) {
		throw new Error(`blueprint ${blueprintId}: its result has no definition`);
	}
	const { quantity, result } = record;
	return {
		inventoryId: String(inventoryId),
		message:
			quantity === 1
				? `You crafted a ${result.name}.`
				: `You crafted ${quantity} ${result.name}s.`,
		record,
	};
}
