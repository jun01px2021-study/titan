// The "Gift card" and "EXP pack" kinds of the Staff Item Editor, apart from
// ./staff-item-kinds so that file stays short.

import type { ItemKindDef } from "./staff-item-kinds";

export const CURRENCY_ITEM_KINDS: readonly ItemKindDef[] = [
	{
		group: "currency",
		hint: "Adds this many dollars of credits to the wallet when used.",
		id: "giftCard",
		input: "giftCard",
		label: "Gift card",
		types: ["Miscellaneous"],
	},
	{
		group: "currency",
		hint: "Adds this much EXP when used. EXP packs are priced in gems.",
		id: "expPack",
		input: "expPack",
		label: "EXP pack",
		types: ["Miscellaneous"],
	},
];
