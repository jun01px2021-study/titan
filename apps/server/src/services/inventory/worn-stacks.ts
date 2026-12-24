// Which stack of copies each loadout slot wears (#1724). A slot holds one copy,
// and an Unusual copy stands in a stack of its own (./unusual-stacks.ts), so a
// list marks the worn stack only: the plain copies are not "equipped" while an
// Unusual one is, and the other way round.
import { InventoryItemModel, LoadoutSlotModel, type mongoose } from "@hype/db";

import { stackKey } from "./unusual-stacks";
import { CHANGED_COPY, type WornCandidate, wornCopyOf } from "./worn-copy";
import { NOT_WRAPPED } from "./wrapped";

type ObjectId = mongoose.Types.ObjectId;
type HeldCopy = WornCandidate & {
	_id: ObjectId;
	itemId: ObjectId;
	shiny?: boolean | null;
};

/** One filled slot and the `stackKey` of the copy in it. */
export interface WornStack {
	slot: number;
	stack: string;
}

/** The slots of `preset` that hold one of `itemIds`, each with the stack it wears. */
export async function wornStacks(
	userId: ObjectId,
	preset: number,
	itemIds: readonly ObjectId[]
): Promise<WornStack[]> {
	const slots = await LoadoutSlotModel.find(
		{ itemId: { $in: itemIds }, preset, userId },
		{ inventoryId: 1, itemId: 1, slot: 1 }
	).lean();
	if (slots.length === 0) {
		return [];
	}
	const picked = slots.flatMap((s) => (s.inventoryId ? [s.inventoryId] : []));
	const copies = await InventoryItemModel.find(
		{
			$or: [...CHANGED_COPY, { _id: { $in: picked } }],
			itemId: { $in: slots.flatMap((s) => (s.itemId ? [s.itemId] : [])) },
			userId,
			...NOT_WRAPPED,
		},
		{ itemId: 1, paint: 1, shiny: 1, styles: 1, titleSize: 1, unusual: 1 }
	)
		.sort({ _id: 1 })
		.lean<HeldCopy[]>();
	const copiesOf = Map.groupBy(copies, (copy) => String(copy.itemId));
	return slots.map(({ inventoryId, itemId, slot }) => {
		const worn = wornCopyOf(copiesOf.get(String(itemId)) ?? [], inventoryId);
		// No changed copy at all: a plain one is worn.
		return { slot, stack: stackKey(itemId, worn?.unusual, worn?.shiny) };
	});
}
