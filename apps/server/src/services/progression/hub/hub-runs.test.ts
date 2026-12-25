// The reads behind the board of the contracts hub (#1459): the cards of all
// contracts together ask the store and the law modules once.
// Run: cd apps/server && bun test src/services/progression/hub/hub-runs.test.ts
import { afterAll, beforeAll, describe, expect, spyOn, test } from "bun:test";
import { LawModuleModel, mongoose, StoreItemModel } from "@hype/db";

import { seedContract } from "../../../testing/contracts-hub-fixtures";
import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../../testing/db";
import { boardContracts } from "./hub-runs";

beforeAll(async () => {
	if (mongoose.connection.readyState !== 1) {
		await mongoose.connect(SERVER_TEST_DB_URL);
	}
	await resetTestDatabase();
}, 60_000);

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
});

describe("boardContracts", () => {
	test("reads the store and the law modules once, with pictures and rules", async () => {
		await seedContract("Street Sweeper", { category: "job" });
		await seedContract("Alley Cleaner", { category: "job" });
		const items = spyOn(StoreItemModel, "find");
		const modules = spyOn(LawModuleModel, "find");
		const { cards } = await boardContracts(null, new Date());
		const reads = [items.mock.calls.length, modules.mock.calls.length];
		items.mockRestore();
		modules.mockRestore();
		expect(reads).toEqual([1, 1]);

		expect(cards.map((c) => c.name).sort()).toEqual([
			"Alley Cleaner",
			"Street Sweeper",
		]);
		for (const card of cards) {
			expect(card.rewards).toContainEqual({
				amount: 1,
				item: {
					id: expect.any(String),
					image: "images/items/tag.png",
					name: "Name Tag",
					quality: "Rare",
				},
				kind: "item",
			});
			expect(card.tasks[0]?.rule).toMatchObject({
				module: "kill",
				moduleDescription: "Kill a player",
			});
		}
	});
});
