// The names the in-game shop and a chest's list get (#1744): without colour
// codes, so a multi-colour name tag is not cut in its last word and the shop's
// search finds it.
import {
	beforeAll,
	beforeEach,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";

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
