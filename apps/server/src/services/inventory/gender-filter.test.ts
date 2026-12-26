// The inventory's filter for a pet's gender (#2017): what it lists and counts.
//   cd apps/server && bun src/scripts/test-run.ts bun test --isolate src/services/inventory/gender-filter.test.ts
import { beforeEach, describe, expect, test } from "bun:test";

import { InventoryItemModel } from "@hype/db";

import { clearCache } from "../stats/cache";
import {
	currentOwner,
	makeItem,
	setupInventoryDatabase,
} from "./inventory.fixtures";
import { oid } from "./owned-counts";
import { givePet } from "./pets/testing";
import { type ListInventoryInput, listInventory } from "./queries";

setupInventoryDatabase();

const EVEN = new Date("2026-12-24T12:00:00.002Z");
const ODD = new Date("2026-12-24T12:00:00.003Z");

let ids: { hat: string; her: string; him: string; oldHer: string };

const list = (input: Partial<ListInventoryInput> = {}) => {
	const { userId } = currentOwner();
	return listInventory(
		userId,
		{ facets: true, limit: 50, mode: "inspect", order: 1, page: 1, ...input },
		{ id: String(userId) }
	);
};

const idsOf = ({ items }: Awaited<ReturnType<typeof list>>) =>
	items.map(({ id }) => id).sort();

beforeEach(async () => {
	clearCache();
	const { steamId, userId } = currentOwner();
	const owner = { name: "Owner", steamId, userId: oid(userId) };
	const hat = await makeItem({ name: "Party Hat", type: "Hat" });
	const plain = await InventoryItemModel.create({
		itemId: hat._id,
		steamId,
		userId,
	});
	ids = {
		hat: String(plain._id),
		// Their millisecond says the opposite of what is stored.
		her: (await givePet(owner, { born: ODD, gender: "female" })).id,
		him: (await givePet(owner, { born: EVEN, gender: "male" })).id,
		// From before genders: it follows from the millisecond.
		oldHer: (await givePet(owner, { born: EVEN })).id,
	};
});

describe("the filter for a pet's gender", () => {
	test("lists the pets of one gender, or leaves the list alone", async () => {
		expect((await list()).total).toBe(4);
		expect(idsOf(await list({ gender: "female" }))).toEqual(
			[ids.her, ids.oldHer].sort()
		);
		expect(idsOf(await list({ gender: "male" }))).toEqual([ids.him]);
	});

	test("counts both whatever is chosen, with the other filters on", async () => {
		for (const gender of [undefined, "female", "male"] as const) {
			// biome-ignore lint/performance/noAwaitInLoops: three short reads
			expect((await list({ gender })).facets?.genders).toEqual({
				female: 2,
				male: 1,
			});
		}
		const hats = await list({ category: "Hat" });
		expect(hats.facets?.genders).toBeUndefined();
		const grouped = await list({ mode: "group" });
		expect(grouped.facets?.genders).toEqual({ female: 1, male: 1 });
	});

	test("lists nothing together with a filter no pet fits", async () => {
		const none = await list({ broken: "only", gender: "female" });
		expect(none.total).toBe(0);
		expect(none.facets?.genders).toBeUndefined();
	});

	test("a backpack without a pet has no such filter", async () => {
		await InventoryItemModel.deleteMany({ pet: { $ne: null } });
		expect((await list()).facets?.genders).toBeUndefined();
		expect((await list({ gender: "male" })).total).toBe(0);
	});
});
