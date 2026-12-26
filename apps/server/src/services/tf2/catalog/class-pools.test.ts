// What a random slot set to "everything" picks from (#2285).
//
// Run: bun test src/services/tf2/catalog/class-pools.test.ts (test env, see BRIEF)
import { expect, test } from "bun:test";

import { createClassPools } from "./class-pools";
import { Tf2CatalogUnavailable } from "./json-source";

const art = { i: "picture", m: "model" };
const FILES: Record<string, unknown> = {
	"items-scout.json": {
		items: {
			"13": { ...art, n: "Scattergun", s: "primary" },
			"45": { ...art, n: "The Force-a-Nature", s: "primary" },
			"111": { ...art, m: "hat", n: "Sports Shine", r: ["hat"], s: "cosmetic" },
			"200": { ...art, n: "Scattergun", s: "primary" },
			"8000": { ...art, n: "ETF2L Medal", r: ["medal"], s: "cosmetic" },
		},
	},
	"taunts.json": {
		items: {
			"167": { classes: ["scout"], name: "High Five", picture: null },
			"463": { classes: ["heavy"], name: "Laugh", picture: null },
		},
		v: 1,
	},
};

const pools = createClassPools({
	configured: true,
	load: (name) =>
		name in FILES
			? Promise.resolve(FILES[name])
			: Promise.reject(new Tf2CatalogUnavailable(`${name} is missing`)),
});

test("each item of the slot once, without tournament medals", async () => {
	expect(await pools.pool("scout", "primary")).toEqual([13, 45]);
	expect(await pools.pool("scout", "cosmetic")).toEqual([111]);
	expect(await pools.pool("scout", "pda2")).toEqual([]);
	// The same list until the file is read anew.
	expect(await pools.pool("scout", "primary")).toBe(
		await pools.pool("scout", "primary")
	);
});

test("the taunts of the class", async () => {
	expect(await pools.pool("scout", "taunt")).toEqual([167]);
	expect(await pools.pool("heavy", "taunt")).toEqual([463]);
});

test("a file that is not there says so", async () => {
	await expect(pools.pool("spy", "pda2")).rejects.toBeInstanceOf(
		Tf2CatalogUnavailable
	);
});
