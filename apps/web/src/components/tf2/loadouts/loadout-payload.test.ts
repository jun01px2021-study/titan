import { describe, expect, test } from "bun:test";

import { ApiError } from "@/lib/api-client";

import { type LoadoutLink, readLoadout } from "../loadout-link";
import { loadoutErrorText } from "./loadout-errors";
import {
	kitPayload,
	loadoutPayload,
	openHref,
	payloadLoadout,
	payloadProblem,
	sameLook,
	samePayload,
} from "./loadout-payload";

// The catalog is only read for a class still in its starter kit; every link
// here carries its own kit.
const NO_CATALOG = {} as Parameters<typeof loadoutPayload>[1];

const SOLDIER: LoadoutLink = {
	cls: "soldier",
	effect: "",
	held: "melee",
	kit: {
		cosmetic1: { defindex: 30_743, unusual: 13 },
		cosmetic2: { defindex: 31_101, paint: 15_185_211 },
		melee: { defindex: 128 },
		primary: { defindex: 18 },
	},
	name: "Pan man",
};

describe("loadout payload", () => {
	test("keeps class, held weapon and items by slot", () => {
		const payload = loadoutPayload(SOLDIER, NO_CATALOG);
		expect(payload.class).toBe("soldier");
		expect(payload.held).toBe("melee");
		expect(payload.schemaVersion).toBe(1);
		expect(payload.items.map((item) => item.slot)).toEqual([
			"primary",
			"melee",
			"cosmetic",
			"cosmetic",
		]);
	});

	test("the one effect of an older link rides on the first cosmetic", () => {
		const old = readLoadout(
			"c=soldier&cosmetic1=30743&cosmetic2=31101&effect=burning-flames"
		) as LoadoutLink;
		const { items } = loadoutPayload(old, NO_CATALOG);
		expect(items.filter((item) => item.unusual !== undefined)).toEqual([
			{ defindex: 30_743, slot: "cosmetic", unusual: 13 },
		]);
	});

	test("keeps a weapon's gold and holiday lights", () => {
		const gold = { australium: true, defindex: 205, festive: true };
		const loadout: LoadoutLink = { ...SOLDIER, kit: { primary: gold } };
		const payload = loadoutPayload(loadout, NO_CATALOG);
		expect(payload.items).toEqual([{ ...gold, slot: "primary" }]);
		expect(payloadLoadout(payload, "Pan man")).toEqual(loadout);
		expect(samePayload(payload, loadoutPayload(SOLDIER, NO_CATALOG))).toBe(
			false
		);
	});

	test("keeps the quality of a weapon, a hat, a watch and a taunt", () => {
		const kit: LoadoutLink["kit"] = {
			cosmetic1: { defindex: 378, quality: "vintage", unusual: 13 },
			pda2: { defindex: 30, quality: "genuine" },
			secondary: { defindex: 24, quality: "strange" },
			taunt: { defindex: 1118, quality: "collectors" },
		};
		const loadout: LoadoutLink = { ...SOLDIER, cls: "spy", kit };
		const payload = loadoutPayload(loadout, NO_CATALOG);
		expect(payload.items.map((item) => item.quality)).toEqual([
			"strange",
			"genuine",
			"vintage",
			"collectors",
		]);
		expect(payloadLoadout(payload, "Pan man")).toEqual(loadout);
	});

	test("comes back to the builder as the same loadout", () => {
		const payload = loadoutPayload(SOLDIER, NO_CATALOG);
		const back = payloadLoadout(payload, "Pan man");
		expect(back).toEqual(SOLDIER);
		expect(samePayload(payload, loadoutPayload(back, NO_CATALOG))).toBe(true);
	});

	test("keeps skins, wears, killstreaks, spells, every effect and the taunt", () => {
		const loadout: LoadoutLink = {
			...SOLDIER,
			kit: {
				cosmetic1: {
					defindex: 378,
					paint: 15_185_211,
					spells: ["voices-from-below"],
					unusual: 13,
				},
				cosmetic2: { defindex: 31_101, unusual: 3001 },
				melee: { defindex: 128, killstreak: 1 },
				primary: {
					defindex: 205,
					killstreak: 3,
					killstreaker: 2006,
					sheen: 4,
					skin: 0,
					unusual: 701,
					wear: 2,
				},
				taunt: { defindex: 1118, unusual: 3002 },
			},
		};
		const payload = loadoutPayload(loadout, NO_CATALOG);
		expect(payload.items).toEqual([
			{
				defindex: 205,
				killstreak: 3,
				killstreaker: 2006,
				sheen: 4,
				skin: 0,
				slot: "primary",
				unusual: 701,
				wear: 2,
			},
			{ defindex: 128, killstreak: 1, slot: "melee" },
			{
				defindex: 378,
				paint: 15_185_211,
				slot: "cosmetic",
				spells: ["voices-from-below"],
				unusual: 13,
			},
			{ defindex: 31_101, slot: "cosmetic", unusual: 3001 },
			{ defindex: 1118, slot: "taunt", unusual: 3002 },
		]);
		expect(payloadProblem(payload)).toBeNull();
		expect(payloadLoadout(payload, "Pan man")).toEqual(loadout);
	});

	test("keeps the slot of each taunt", () => {
		const loadout: LoadoutLink = {
			...SOLDIER,
			kit: { taunt: { defindex: 1118 }, taunt3: { defindex: 1172 } },
		};
		const payload = loadoutPayload(loadout, NO_CATALOG);
		expect(payload.items).toEqual([
			{ defindex: 1118, slot: "taunt" },
			{ defindex: 1172, place: 3, slot: "taunt" },
		]);
		expect(payloadProblem(payload)).toBeNull();
		expect(payloadLoadout(payload, "Pan man")).toEqual(loadout);
	});

	test("keeps the random slots with their selection (#2285)", () => {
		const loadout: LoadoutLink = {
			...SOLDIER,
			random: {
				cosmetic3: {
					from: "own",
					items: [{ defindex: 378, unusual: 13 }, { defindex: 502 }],
				},
				primary: { from: "all", items: [] },
				taunt2: { from: "all", items: [{ defindex: 1118 }] },
			},
		};
		const payload = loadoutPayload(loadout, NO_CATALOG);
		expect(payload.random).toEqual([
			{ from: "all", items: [], slot: "primary" },
			{
				from: "own",
				items: [
					{ defindex: 378, slot: "cosmetic", unusual: 13 },
					{ defindex: 502, slot: "cosmetic" },
				],
				place: 3,
				slot: "cosmetic",
			},
			{
				from: "all",
				items: [{ defindex: 1118, slot: "taunt" }],
				place: 2,
				slot: "taunt",
			},
		]);
		expect(payload.items).toHaveLength(4);
		expect(payloadProblem(payload)).toBeNull();
		expect(payloadLoadout(payload, "Pan man")).toEqual(loadout);
		expect(samePayload(payload, loadoutPayload(SOLDIER, NO_CATALOG))).toBe(
			false
		);
	});

	test("a random hat is numbered after the hats that are on", () => {
		const kit = { cosmetic3: { defindex: 502 } };
		const random = { cosmetic2: { from: "all", items: [] } } as const;
		expect(kitPayload("scout", "primary", kit, random)).toMatchObject({
			items: [{ defindex: 502, slot: "cosmetic" }],
			random: [{ place: 2, slot: "cosmetic" }],
		});
	});

	test("a saved name longer than the builder takes is cut", () => {
		const payload = loadoutPayload(SOLDIER, NO_CATALOG);
		expect(payloadLoadout(payload, "x".repeat(80)).name).toHaveLength(60);
	});

	test("a valid payload has no problem", () => {
		expect(payloadProblem(loadoutPayload(SOLDIER, NO_CATALOG))).toBeNull();
	});

	test("opens for anybody by its share slug", () => {
		expect(openHref("abc123")).toBe("/loadout/shared/abc123");
	});
});

describe("the look of an item", () => {
	const HAT = { defindex: 378, paint: 15_185_211, unusual: 13 };

	test("is the same when a part of it is only written as off", () => {
		expect(sameLook(HAT, { ...HAT, australium: false })).toBe(true);
	});

	test("differs by its paint, its effect or a spell", () => {
		expect(sameLook(HAT, { ...HAT, paint: 1 })).toBe(false);
		expect(sameLook(HAT, { defindex: 378, paint: 15_185_211 })).toBe(false);
		expect(sameLook(HAT, { ...HAT, spells: ["voices-from-below"] })).toBe(
			false
		);
	});

	test("a class with nothing on is saved with no items", () => {
		expect(kitPayload("medic", "melee", {})).toEqual({
			class: "medic",
			held: "melee",
			items: [],
			schemaVersion: 1,
		});
	});
});

describe("loadout error text", () => {
	test("every creation code has its own words", () => {
		for (const code of [
			"CREATION_QUOTA_EXCEEDED",
			"NAME_NOT_ALLOWED",
			"OWN_CREATION",
			"SAVED_LIST_FULL",
			"TF2_CATALOG_UNAVAILABLE",
		]) {
			const text = loadoutErrorText(new ApiError(400, code, "server"));
			expect(text).not.toBe("server");
			expect(text).not.toContain("—");
		}
	});

	test("a refused item quotes the server's first issue", () => {
		const error = new ApiError(400, "LOADOUT_ITEMS_INVALID", "server", {
			issues: [{ message: "Soldier can't wear the Pyrovision Goggles" }],
		});
		expect(loadoutErrorText(error)).toBe(
			"Soldier can't wear the Pyrovision Goggles. Change it, then save again."
		);
	});

	test("signed out asks for Steam sign-in", () => {
		expect(loadoutErrorText(new ApiError(401, "UNAUTHORIZED", "x"))).toBe(
			"Sign in with Steam first."
		);
	});
});
