// The notice of a gift: "a" or "an" from the word that follows (#2293).
import { expect, test } from "bun:test";

import { NotificationModel } from "@hype/db";
import { buyGiftCard } from "./shop";
import { makeItem, makeUser, setupTestDb } from "./test-helpers";

setupTestDb("gift-notice");

const key = () => crypto.randomUUID();

test.each([
	["$5 Gift Card", "Common", "a Common $5 Gift Card"],
	["$5 Gift Card", "Uncommon", "an Uncommon $5 Gift Card"],
	["$8 Gift Card", "", "an $8 Gift Card"],
	["$10 Gift Card", "", "a $10 Gift Card"],
])("gift notice reads right: %s, %s", async (name, quality, words) => {
	const buyer = await makeUser({ credits: 2000 });
	const friend = await makeUser();
	const card = await makeItem({
		function: "Item_Gift5",
		name,
		price: 1000,
		quality,
	});
	await buyGiftCard(buyer, card, String(friend), key());
	const notice = await NotificationModel.findOne({
		recipientId: friend,
	}).lean();
	expect(notice?.message).toEndWith(` has gifted you ${words}.`);
});
