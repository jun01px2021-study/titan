// `store.purchase` answers `equippable`: the game asks "Equip it?" only for an
// item that fits a loadout slot (#2310). One that fits is in store.test.ts.
import {
	beforeAll,
	beforeEach,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";

import type { StorePurchaseResult } from "@hype/game-contract";

import type { App } from "../../../app";
import { setupGameTests } from "../testing/setup";
import { createSimServer } from "../testing/sim";
import { A, join, only, resetStore, STORE_MODELS, seedItems } from "./test-kit";

const PET_FOOD = 7001;

let app: App;

setDefaultTimeout(30_000);

beforeAll(async () => {
	app = await setupGameTests([...STORE_MODELS]);
}, 120_000);

beforeEach(resetStore);

test("an item that fits no loadout slot is not offered to equip", async () => {
	await seedItems([
		{ legacyId: PET_FOOD, name: "Fish", price: 100, type: "Pet Food" },
	]);
	const sim = await createSimServer(app);
	await join(sim, A, 100_000);
	const row = sim.emit(
		"store.purchase",
		A,
		{ itemRef: String(PET_FOOD), quantity: 1 },
		{ immediate: true }
	);
	const { results } = await sim.flush();
	const r = only(results, sim, row.seq);
	expect(r.status).toBe("applied");
	expect((r.result as StorePurchaseResult).equippable).toBe(false);
});
