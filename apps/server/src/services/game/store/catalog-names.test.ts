// The names the in-game shop and a chest's list get (#1744): without colour
// codes, so a multi-colour name tag is not cut in its last word and the shop's
// search finds it. And the category an item is listed under (#1829).
import {
	beforeAll,
	beforeEach,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";

import { CONSUMABLE_KIND_TYPES } from "@hype/contracts/consumable-kinds";
import type { CatalogPage, ChestContentsPage } from "@hype/game-contract";

import type { App } from "../../../app";
import { setupGameTests } from "../testing/setup";
import { createSimServer } from "../testing/sim";
import { resetStore, STORE_MODELS, seedItems } from "./test-kit";

const CHEST_REF = 7101;

let app: App;

setDefaultTimeout(30_000);

beforeAll(async () => {
	app = await setupGameTests([...STORE_MODELS]);
}, 120_000);

beforeEach(resetStore);

test("a multi-colour name goes to the game plain and whole", async () => {
	await seedItems([
		{
			function: "Chest",
			legacyId: CHEST_REF,
			name: "Rare Chest",
			price: 300,
			quality: "Rare",
		},
		{
			legacyId: 7102,
			name: "Name Tag: #5773f1B#6073efl#6a74eea#7374ecc#7c74eak #8575e9K#8e75e7n#9875e5i#a176e4g#aa76e2h#b476e0t",
			price: 1000,
			quality: "Rare",
			type: "Name Tag",
		},
		{ legacyId: 7103, name: "Epic A", price: 100, quality: "Epic" },
	]);
	const sim = await createSimServer(app);
	const read = async <T>(path: string) =>
		(await (await sim.request("GET", path)).json()) as T;

	const shop = await read<CatalogPage>("/catalog?limit=5");
	expect(shop.items.map((item) => item.n)).toContain("Name Tag: Black Knight");

	const chest = await read<ChestContentsPage>(
		`/catalog/chests/${CHEST_REF}/contents`
	);
	expect(chest.items.map((item) => item.n)).toContain("Name Tag: Black Knight");
});

test("tools and Paint Cans are under Consumable in the in-game shop (#1829)", async () => {
	await seedItems([
		{ legacyId: 7201, name: "Counter", price: 500, type: "Strangifier" },
		{ legacyId: 7202, name: "Colour", price: 500, type: "Paint Can" },
		{ legacyId: 7203, name: "Path", price: 500, type: "Trail" },
	]);
	const sim = await createSimServer(app);
	const read = async (query: string) =>
		(await (
			await sim.request("GET", `/catalog?${query}`)
		).json()) as CatalogPage;

	const shop = await read("limit=5");
	expect(new Map(shop.items.map((item) => [item.n, item.t]))).toEqual(
		new Map([
			["Counter", "Consumable"],
			["Colour", "Consumable"],
			["Path", "Trail"],
		])
	);
	// Each comes with its group of the Browse list (#1972).
	expect(shop.categories).toContainEqual({ g: "Use in game", t: "Consumable" });
	expect(shop.categories).toContainEqual({
		g: "Sounds and music",
		n: "Battle Cry",
		t: "Battle Call",
	});
	const categories = (shop.categories ?? []).map(({ t }) => t);
	expect(categories).toContain("Consumable");
	const nested = new Set<string>(CONSUMABLE_KIND_TYPES);
	expect(categories.filter((type) => nested.has(type))).toEqual([]);

	// A server that is up still has the old category: every update moves them.
	const later = Math.floor(Date.now() / 1000) + 3600;
	const update = await read(`limit=5&since=${later}`);
	expect(update.items.map((item) => item.n).sort()).toEqual([
		"Colour",
		"Counter",
	]);
});
