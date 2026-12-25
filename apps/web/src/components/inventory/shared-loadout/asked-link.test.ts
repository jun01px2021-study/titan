/// <reference types="bun" />
// Shared addresses (#2031): a link of the old Builder names a saved loadout
// and its items both, and opens the saved one unless the items were changed.
import { describe, expect, test } from "bun:test";

import { readLoadout, writeLoadout } from "@/components/tf2/loadout-link";
import {
	type LoadoutPayload,
	loadoutHref,
} from "@/components/tf2/loadouts/loadout-payload";

import { askedOf, linkIn } from "./asked-link";

const SAVED: LoadoutPayload = {
	class: "scout",
	held: "primary",
	items: [
		{ defindex: 45, slot: "primary" },
		{ defindex: 617, paint: 0xb8_38_3b, slot: "cosmetic" },
	],
	schemaVersion: 1,
};
const SAME = {
	c: "scout",
	cosmetic1: "617-pb8383b",
	name: "Fast legs",
	primary: "45",
	team: "blu",
};

describe("the items of a shared link", () => {
	test("are the saved loadout's own when nothing was changed", () => {
		expect(askedOf(linkIn(SAME), SAVED)).toEqual({ link: null, team: "blu" });
	});

	test("win over the saved loadout when they differ", () => {
		const { link } = askedOf(linkIn({ ...SAME, primary: "220" }), SAVED);
		expect(link?.kit?.primary?.defindex).toBe(220);
	});

	test("stand on their own when the saved loadout is gone", () => {
		expect(askedOf(linkIn(SAME), null).link?.name).toBe("Fast legs");
	});

	test("are not asked for by a link with only a class", () => {
		expect(askedOf(linkIn({ c: "scout" }), SAVED).link).toBeNull();
	});

	test("nor by one without a class", () => {
		expect(linkIn({ primary: "45" })).toBeNull();
		expect(askedOf(null, SAVED).link).toBeNull();
	});

	test("come back whole from the address they are written to", () => {
		const link = linkIn(SAME);
		expect(link).not.toBeNull();
		if (link) {
			const [, search = ""] = loadoutHref(link).split("?");
			expect(writeLoadout(readLoadout(search) ?? link)).toBe(
				writeLoadout(link)
			);
		}
	});
});
