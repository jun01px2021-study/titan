// The 3-day hold (#483) and birthday gifts: a held item cannot be given, and
// a gift that was sent can always be unwrapped.
import { beforeEach, describe, expect, test } from "bun:test";
import { AccountModel, InventoryItemModel, UserModel } from "@hype/db";

import { clearTestDatabase } from "../../testing/db";
import { openGift } from "./open";
import { sendGift } from "./send";
import {
	at,
	birthdayPair,
	codeOf,
	give,
	inventoryOf,
	makeItem,
	oid,
	setupGiftDb,
	type TestPlayer,
} from "./test-helpers";
import { listGiftable } from "./views";

setupGiftDb();
beforeEach(() => clearTestDatabase());

const NOW = at(6, 15);

/** The hold reads the real clock: this player signed up just now. */
const signedUpNow = (player: TestPlayer) =>
	UserModel.updateOne(
		{ _id: player.userId },
		{ $set: { createdAt: new Date() } }
	);

const linkedSteamNow = (player: TestPlayer) =>
	AccountModel.create({
		accountId: player.steamId,
		createdAt: new Date(),
		providerId: "steam",
		userId: oid(player),
	});

async function setUp() {
	const { receiver, sender } = await birthdayPair(NOW);
	const items = await give(sender, await makeItem(), 1);
	const send = () =>
		sendGift(sender, { items, to: receiver.steamId, wrap: "kraft" }, NOW);
	return { items, receiver, send, sender };
}

describe("birthday gifts and the hold", () => {
	test("a player on hold cannot give, and the list says why", async () => {
		const { items, send, sender } = await setUp();
		await signedUpNow(sender);
		expect(await codeOf(send)).toBe("ITEM_ON_HOLD");
		expect(await inventoryOf(sender)).toEqual(items);
		const page = await listGiftable(sender.userId, {
			limit: 10,
			page: 1,
			skip: 0,
		});
		expect(page.items[0]?.blocked).toContain("On hold until");
	});

	test("a copy that was just bought cannot be given", async () => {
		const { items, send } = await setUp();
		await InventoryItemModel.updateOne(
			{ _id: items[0] },
			{ $set: { heldUntil: new Date(Date.now() + 60_000) } }
		);
		expect(await codeOf(send)).toBe("ITEM_ON_HOLD");
	});

	test("unwrapping works while both players are on hold", async () => {
		const { items, receiver, send, sender } = await setUp();
		const sent = await send();
		await signedUpNow(receiver);
		await linkedSteamNow(receiver);
		await signedUpNow(sender);
		await openGift(receiver, sent.id, NOW);
		expect(await inventoryOf(receiver)).toEqual(items);
	});
});
