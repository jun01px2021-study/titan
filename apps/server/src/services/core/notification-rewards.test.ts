// The rewards of a notification (#1779): items get the picture and rarity
// they have now, amounts stay, and a row without rewards has none.
import { beforeEach, describe, expect, test } from "bun:test";
import { mongoose, StoreItemModel } from "@hype/db";

import { clearTestDatabase } from "../../testing/db";
import { setupTestDb } from "../commerce/test-helpers";
import { loadNotificationRewards, rewardPayload } from "./notification-rewards";

setupTestDb("notification-rewards");
beforeEach(clearTestDatabase);

const row = (payload: unknown) => ({
	_id: new mongoose.Types.ObjectId(),
	payload,
});

describe("notification rewards", () => {
	test("items with their picture, amounts as they are, in the stored order", async () => {
		const item = await StoreItemModel.create({
			image: "images/items/miscellaneous/chest.png",
			name: "Chest",
			quality: "Legendary",
			type: "Chest",
		});
		const chest = {
			amount: null,
			currency: null,
			itemId: String(item._id),
			name: "Legendary Chest",
		};
		const credits = {
			amount: 50_000,
			currency: "credits" as const,
			itemId: null,
			name: "$500.00",
		};
		const gone = { ...chest, itemId: "f".repeat(24), name: "Old Hat" };
		const paid = row(rewardPayload([credits, chest, gone], "It fell."));
		const rewards = await loadNotificationRewards([
			row({ href: "/legends" }),
			paid,
			row(null),
		]);
		expect([...rewards]).toEqual([
			[
				String(paid._id),
				{
					items: [
						{ ...credits, image: null, quality: null, type: null },
						{
							...chest,
							image: "images/items/miscellaneous/chest.png",
							quality: "Legendary",
							type: "Chest",
						},
						{ ...gone, image: null, quality: null, type: null },
					],
					text: "It fell.",
				},
			],
		]);
	});

	test("rewards of another shape are left out", async () => {
		const rows = [
			row({ rewards: [], rewardText: "Nothing." }),
			row({ rewards: [{ itemId: "x" }], rewardText: "Odd." }),
			row({ rewards: "all" }),
		];
		expect((await loadNotificationRewards(rows)).size).toBe(0);
	});
});
