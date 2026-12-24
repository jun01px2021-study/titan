// The counts of a move to another Steam account (#246) on rows that do not hold
// both ids of their player: none may be missed, or a new account that has
// something of value is not refused. Which ids are asked for: own-keys.test.ts.
import { afterAll, beforeAll, beforeEach, expect, test } from "bun:test";

import {
	db,
	makeUser,
	setUpCast,
	type TestUser,
	tearDown,
} from "../../../testing/staff-people-harness";

const { playerRows, targetRows } = await import("./rows");

const { ChatMessageModel, InventoryItemModel } = db;
const { ObjectId } = db.mongoose.Types;

let player: TestUser;
let target: TestUser;

const subjectOf = (user: TestUser) => ({
	steamId: user.steamId,
	userId: new ObjectId(user.id),
});

/** An older item: the SteamID64 of its owner and no user id. */
const giveOldItem = (user: TestUser) =>
	InventoryItemModel.collection.insertOne({
		itemId: new ObjectId(),
		steamId: user.steamId,
	});

const one = (collection: string) => ({ capped: false, collection, count: 1 });

beforeAll(async () => {
	await setUpCast();
}, 60_000);
beforeEach(async () => {
	player = await makeUser("user");
	target = await makeUser("user");
});
afterAll(tearDown, 60_000);

test("an item without a user id refuses the new account that holds it", async () => {
	expect((await targetRows(subjectOf(target))).clashes).toEqual([]);
	await giveOldItem(target);
	expect((await targetRows(subjectOf(target))).clashes).toEqual([
		one("store_inventory"),
	]);
});

test("an item without a user id is counted for the player who keeps it", async () => {
	await giveOldItem(player);
	const { moves } = await playerRows(subjectOf(player));
	expect(moves).toContainEqual(one("store_inventory"));
});

test("a chat line with the locked account's user id and the new SteamID64 is found after the move", async () => {
	const locked = subjectOf(target);
	await ChatMessageModel.collection.insertOne({
		channel: "global",
		createdAt: new Date(),
		message: "Sent during the move",
		steamId: player.steamId,
		userId: locked.userId,
	});
	const { clashes } = await targetRows(locked, { movedTo: player.steamId });
	expect(clashes).toContainEqual(one("chat_messages"));
});
