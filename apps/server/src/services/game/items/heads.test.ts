// `items.head.keep` (#883): the head of a destroyed MvM robot becomes a real
// inventory copy; one definition per class and size, one found entry per copy.
//
// Run: bun test src/services/game/items/heads.test.ts (test env, see BRIEF)
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";

import { FoundEntryModel, InventoryItemModel, StoreItemModel } from "@hype/db";
import { ROBOT_HEAD_ITEM_TYPE, type RobotHead } from "@hype/game-contract";

import type { App } from "../../../app";
import { clearGameDb, setupGameTests } from "../testing/setup";
import { createSimServer, type SimServer } from "../testing/sim";

const A = "76561198000004322";

let app: App;

beforeAll(async () => {
	app = await setupGameTests(["FoundEntry", "StoreItem"]);
}, 120_000);

beforeEach(async () => {
	await clearGameDb();
});

async function keep(sim: SimServer, head: RobotHead) {
	const row = sim.emit("items.head.keep", A, { ...head });
	const { results } = await sim.flush();
	return results.get(sim.eventId(row.seq));
}

describe("items.head.keep", () => {
	test("adds the head as a copy that can be traded", async () => {
		const sim = await createSimServer(app);
		sim.connect(A);
		await sim.flush();
		const res = await keep(sim, { classType: 3, size: "giant" });
		expect(res?.status).toBe("applied");
		const result = res?.result as {
			inventoryId: string;
			name: string;
			quality: string;
		};
		expect(result.name).toBe("Giant Soldier Robot Head");
		expect(result.quality).toBe("Epic");

		const def = await StoreItemModel.findOne({
			weaponKey: "head:giant:3",
		}).lean();
		expect(def).toMatchObject({
			image: "art/items/robot-head-soldier-giant.webp",
			isGiftable: true,
			isMarketable: true,
			isTradable: true,
			name: "Giant Soldier Robot Head",
			quality: "Epic",
			type: ROBOT_HEAD_ITEM_TYPE,
		});
		const copy = await InventoryItemModel.findById(result.inventoryId).lean();
		expect(String(copy?.itemId)).toBe(String(def?._id));

		const found = await FoundEntryModel.find({
			"ref.id": result.inventoryId,
		}).lean();
		expect(found).toHaveLength(1);
		expect(found[0]).toMatchObject({ method: "drop", seenOn: "game" });
	});

	test("one definition per class and size", async () => {
		const sim = await createSimServer(app);
		sim.connect(A);
		await sim.flush();
		await keep(sim, { classType: 1, size: "robot" });
		const again = await keep(sim, { classType: 1, size: "robot" });
		expect(again?.status).toBe("applied");
		expect(
			await StoreItemModel.countDocuments({ type: ROBOT_HEAD_ITEM_TYPE })
		).toBe(1);
	});

	test("every Sentry Buster has the same head", async () => {
		const sim = await createSimServer(app);
		sim.connect(A);
		await sim.flush();
		const res = await keep(sim, { classType: 4, size: "buster" });
		expect(res?.result).toMatchObject({ name: "Sentry Buster Head" });
		expect(
			await StoreItemModel.countDocuments({ weaponKey: "head:buster" })
		).toBe(1);
	});
});
