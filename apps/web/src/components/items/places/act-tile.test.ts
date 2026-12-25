/// <reference types="bun" />
// What one press in the item popover does (#2030).
import { describe, expect, test } from "bun:test";
import type { OwnedWearable } from "@hype/contracts/inventory";

import { actOf } from "@/components/inventory/use-item-act";

const wearable = (change: Partial<OwnedWearable> = {}): OwnedWearable => ({
	id: "copy",
	itemId: "item",
	slots: [16],
	worn: [],
	...change,
});
const label = (...args: Parameters<typeof actOf>) => actOf(...args)?.label;

describe("the action in the item popover", () => {
	test("a chest opens and an item is used", () => {
		expect(label({ action: "open", id: "1" }, undefined, false)).toBe("Open");
		expect(label({ action: "open-fragment", id: "1" }, undefined, false)).toBe(
			"Open"
		);
		expect(label({ action: "use", id: "1" }, undefined, false)).toBe("Use");
	});

	test("no chest for a player under 18", () => {
		expect(actOf({ action: "open", id: "1" }, undefined, true)).toBeNull();
	});

	test("Equip, until it is worn; a site look keeps the link", () => {
		const none = { action: null, id: "1" };
		expect(label(none, wearable(), false)).toBe("Equip");
		const worn = [{ label: "Trail", preset: 0, slot: 16 }];
		expect(actOf(none, wearable({ worn }), false)).toBeNull();
		expect(actOf(none, wearable({ slots: [] }), false)).toBeNull();
		expect(actOf(undefined, undefined, false)).toBeNull();
	});
});
