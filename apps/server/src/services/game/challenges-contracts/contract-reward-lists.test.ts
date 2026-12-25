// The rewards of many contracts at once (`contractRewardLists`, for the
// Contract market): the same answer as one by one, in two reads.
import { describe, expect, spyOn, test } from "bun:test";
import {
	ContractModel,
	GameContractRewardModel,
	mongoose,
	StoreItemModel,
} from "@hype/db";

import { seedStore, setupSuite } from "./challenges-contracts.fixtures";
import { contractRewardLists, contractRewards } from "./contract-info";

setupSuite();

describe("the rewards of many contracts", () => {
	test("are the same as one by one, in two reads", async () => {
		const store = await seedStore();
		const [first, second, none] = await ContractModel.insertMany([
			{ enabled: true, name: "First" },
			{ enabled: true, name: "Second" },
			{ enabled: true, name: "Without rewards" },
		]);
		if (!(first && second && none)) {
			throw new Error("no contracts");
		}
		await GameContractRewardModel.insertMany([
			{ contractId: first._id, itemId: store.get(5000), quantity: 2 },
			{ contractId: second._id, itemId: store.get(2302), quantity: 7 },
			{ contractId: first._id, itemId: store.get(2302), quantity: 3 },
			{ contractId: first._id, itemId: store.get(2301), quantity: 20 },
			// An item that is gone from the store is left out.
			{
				contractId: second._id,
				itemId: new mongoose.Types.ObjectId(),
				quantity: 1,
			},
		]);
		const ids = [first._id, second._id, none._id];

		const rows = spyOn(GameContractRewardModel, "find");
		const items = spyOn(StoreItemModel, "find");
		const lists = await contractRewardLists(ids);
		const reads = [rows.mock.calls.length, items.mock.calls.length];
		rows.mockRestore();
		items.mockRestore();
		expect(reads).toEqual([1, 1]);

		for (const id of ids) {
			// biome-ignore lint/performance/noAwaitInLoops: 3 contracts in a test
			const alone = await contractRewards(id);
			expect(lists.get(String(id)) ?? []).toEqual(alone);
		}
		expect(lists.get(String(first._id))).toHaveLength(3);
		expect(lists.get(String(second._id))).toHaveLength(1);
	});

	test("ask nothing for no contracts", async () => {
		const rows = spyOn(GameContractRewardModel, "find");
		const lists = await contractRewardLists([]);
		const reads = rows.mock.calls.length;
		rows.mockRestore();
		expect(lists.size).toBe(0);
		expect(reads).toBe(0);
	});
});
