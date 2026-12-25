// The Double XP cheat code (#264) as a catalogue item. Used in game through
// `store.use` or on the website (./use.ts `applyDoubleXp`); the reward kernel
// doubles the XP (services/game/economy/double-xp.ts).
//
// The ensure-released-items job writes the row at price 0, like the red packet:
// it is in no shop and drops from no chest until staff decide on both.
import {
	CHEAT_CODE_ITEM_TYPE,
	CHEAT_CODES,
	CHEAT_PERSONAL_CAP_SECONDS,
	DOUBLE_XP_CHEAT_KEY,
	DOUBLE_XP_FUNCTION,
} from "@hype/game-contract";

import { type CatalogItemDef, ensureReleasedItems } from "./released-items";

/** Legacy id, the first free one after the MvM cash packs (4021 to 4023). */
export const DOUBLE_XP_ID = 4024;

const SECONDS =
	CHEAT_CODES.find((code) => code.key === DOUBLE_XP_CHEAT_KEY)?.seconds ?? 0;

export const DOUBLE_XP_ITEM: CatalogItemDef = {
	description: `All XP you earn counts twice for ${SECONDS / 60} minutes, challenge, contract and quest rewards too. It works on top of your other XP boosts. Using another one while it runs adds its time, up to ${CHEAT_PERSONAL_CAP_SECONDS / 60} minutes from now. EXP packs give the XP written on them. Use it in game or here in your inventory.`,
	function: DOUBLE_XP_FUNCTION,
	image: "images/items/cheatcodes/double-xp-elixir.png",
	legacyId: DOUBLE_XP_ID,
	name: "Cheat Code: Double XP",
	price: 0,
	quality: "Rare",
	type: CHEAT_CODE_ITEM_TYPE,
};

/** Adds the Double XP code to the catalogue when it is missing (1 or 0). */
export const ensureDoubleXpItem = (): Promise<number> =>
	ensureReleasedItems([DOUBLE_XP_ITEM]);
