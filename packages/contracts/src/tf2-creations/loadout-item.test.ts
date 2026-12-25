/// <reference types="bun" />
import { expect, test } from "bun:test";

import { keptWeaponSlot } from "./loadout-item";

test("a weapon kept in MvM takes the slot TF2 gives it on that class", () => {
	const slots = (tfClass: Parameters<typeof keptWeaponSlot>[0]) =>
		[0, 1, 2].map((place) => keptWeaponSlot(tfClass, place));
	expect(slots("scout")).toEqual(["primary", "secondary", "melee"]);
	expect(slots("spy")).toEqual(["secondary", "building", "melee"]);
});
