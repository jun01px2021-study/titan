// The Strangifier and the Strange Count Transfer Tool shop items (#1358): used
// from the inventory on the website (./strange.ts), so like the Naming Tag they
// wait for no game contract function: the ensure-released-items job adds them
// with the API deploy that can use them.
import { STRANGE_TOOLS } from "@hype/contracts/strange-tools";

import { type CatalogItemDef, ensureReleasedItems } from "./released-items";

const { strangifier, transfer } = STRANGE_TOOLS;

/** Legacy ids, between the Bounty Head (4035) and the meme sounds (4040). */
export const STRANGIFIER_ID = 4036;
export const STRANGE_TRANSFER_ID = 4037;

export const STRANGE_ITEMS: readonly CatalogItemDef[] = [
	{
		description:
			"Use it on an item you own that you can equip to make it Strange. A Strange item counts your kills while you have it equipped, and its rank goes up with them. The count stays on that one item, also when you trade it. The Strangifier is used up.",
		function: strangifier.function,
		image: "art/items/item-strangifier.svg",
		legacyId: STRANGIFIER_ID,
		// Two old collectables are called just "Strangifier".
		name: "Item Strangifier",
		price: 4999,
		quality: "Rare",
		type: strangifier.type,
	},
	{
		description:
			"Use it to move all kills of one Strange item you own to another Strange copy of the same item. The first copy stays Strange and starts at 0 again. The tool is used up.",
		function: transfer.function,
		image: "art/items/strange-transfer-tool.svg",
		legacyId: STRANGE_TRANSFER_ID,
		name: transfer.type,
		price: 2499,
		quality: "Uncommon",
		type: transfer.type,
	},
];

/** Adds both tools to the catalog when they are missing (how many were added). */
export const ensureStrangeItems = (): Promise<number> =>
	ensureReleasedItems([...STRANGE_ITEMS]);
