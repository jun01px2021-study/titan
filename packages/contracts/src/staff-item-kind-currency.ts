// The "Gift card" and "EXP pack" kinds of the Staff Item Editor, apart from
// ./staff-item-kinds so that file stays short.

import type { ItemKindDef } from "./staff-item-kinds";

export const CURRENCY_ITEM_KINDS: readonly ItemKindDef[] = [
	{
		group: "currency",
		id: "giftCard",
		input: "giftCard",
		label: "Gift card",
		types: ["Miscellaneous"],
	},
	{
		group: "currency",
		id: "expPack",
		input: "expPack",
		label: "EXP pack",
		types: ["Miscellaneous"],
	},
];
