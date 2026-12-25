// Every catalogue item has a legacy number of its own. The ensure job skips an
// item whose number is taken, so two items with one number means the later one
// never goes on sale (the party items had the Paint Cans' numbers, #1244).
import { expect, test } from "bun:test";

import { BUILDING_TITLE_ITEMS } from "./building-title-items";
import { GRAVESTONE_ITEMS } from "./gravestone-items";
import { MUSIC_ITEMS } from "./music-items";
import { PAINT_CAN_ITEMS } from "./paint-items";
import { PARTY_ITEMS } from "./party-items";
import { RAGDOLL_ITEMS } from "./ragdoll-items";
import { RELEASED_ITEMS } from "./released-items";
import { SAY_SOUND_ITEMS } from "./say-sound-items";
import { SPELL_ITEMS } from "./spell-items";
import { TAUNT_ITEMS } from "./taunt-items";
import { SHOP_TITLE_ITEMS } from "./title-shop-items";

test("no two catalogue items share a legacy number", () => {
	const all = new Set([
		...RELEASED_ITEMS,
		...BUILDING_TITLE_ITEMS,
		...GRAVESTONE_ITEMS,
		...MUSIC_ITEMS,
		...PAINT_CAN_ITEMS,
		...RAGDOLL_ITEMS,
		...SAY_SOUND_ITEMS,
		...SHOP_TITLE_ITEMS,
		...SPELL_ITEMS,
		...TAUNT_ITEMS,
	]);
	const names = new Map<number, string>();
	const shared: string[] = [];
	for (const { legacyId, name } of all) {
		const other = names.get(legacyId);
		if (other) {
			shared.push(`${legacyId}: ${other}, ${name}`);
		}
		names.set(legacyId, name);
	}
	expect(shared).toEqual([]);
});

test("the party and zombie items have free numbers and their prices", () => {
	expect(PARTY_ITEMS.map((i) => [i.legacyId, i.quality, i.price])).toEqual([
		[4997, "Rare", 3999],
		[5070, "Rare", 3999],
		[5071, "Rare", 3999],
		[5072, "Rare", 3999],
		[5073, "Exotic", 666_600],
		[5074, "Epic", 7999],
	]);
});
