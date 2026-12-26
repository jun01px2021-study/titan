// Ways to cheat at a live trade table (#535), against the database: an item
// made worse after the other player confirmed, a blocked player who goes on,
// and a seat kept by a table nobody sits at.
// Requires the local replica set: bun test apps/server/src/services/market
import { describe, expect, test } from "bun:test";
import { BlockModel, InventoryItemModel, LiveTradeModel } from "@hype/db";

import type { Actor } from "./common";
import {
	copiesOf,
	giveItem,
	makeItem,
	rejectedCodes,
	setupMarketDb,
} from "./exchange-test-helpers";
import {
	invite,
	onlineUser,
	openTable,
	press,
	tableOf,
	toReview,
} from "./live-trade-test-helpers";
import { readTable } from "./live-trade-views";
import { actAtTable, sayAtTable } from "./live-trades";

setupMarketDb();

const codeOf = async (work: Promise<unknown>) =>
	rejectedCodes(await Promise.allSettled([work]))[0];

/** BLU's hat, with a name on its tag, lies on the table. */
async function namedHat() {
	const red = await onlineUser("red", 1000);
	const blu = await onlineUser("blu");
	const hat = await makeItem();
	const row = await giveItem(blu, hat._id);
	const named = (text: string | null) =>
		InventoryItemModel.updateOne(
			{ _id: row._id },
			text
				? { $set: { customName: { at: new Date(), text } } }
				: { $unset: { customName: 1 } }
		);
	await named("The good one");
	const id = await openTable(red, blu);
	await press(blu, id, { itemId: String(row._id), type: "add_item" });
	return { blu, hat, id, named, red, row };
}

const block = (blocker: Actor, blocked: Actor) =>
	BlockModel.create({
		blockedId: blocked.userId,
		blockerId: blocker.userId,
	});

describe("an item its owner changes on the table", () => {
	test("putting it down is not a change, and looking again finds none", async () => {
		const { id, red } = await namedHat();
		const { version } = (await tableOf(id)).state;
		await press(red, id, "ready");
		expect((await tableOf(id)).state.version).toBe(version);
	});

	test("after the other player confirmed: nothing moves, both look again", async () => {
		const { blu, hat, id, named, red } = await namedHat();
		await press(red, id, { amount: 300, type: "set_credits" });
		await toReview(red, blu, id);
		await press(red, id, "confirm");
		await named(null);
		expect(await codeOf(press(blu, id, "confirm"))).toBe("LIVE_TRADE_REFUSED");
		expect(await copiesOf(red, hat._id)).toBe(0);
		const { state } = await tableOf(id);
		expect(state.phase).toBe("open");
		expect(state.sides.red.confirmed).toBe(false);
		expect(state.sides.red.ready).toBe(false);
		// Both agree to the item as it is now.
		await toReview(red, blu, id);
		await press(red, id, "confirm");
		await press(blu, id, "confirm");
		expect(await copiesOf(red, hat._id)).toBe(1);
	});
});

describe("a player the other one blocked", () => {
	test("cannot write or press Ready, and can still leave", async () => {
		const { blu, id, red } = await namedHat();
		await block(red, blu);
		expect(await codeOf(sayAtTable(blu, id, "hello?"))).toBe("BLOCKED");
		expect(await codeOf(press(blu, id, "ready"))).toBe("BLOCKED");
		await actAtTable(blu, id, { type: "cancel" });
		expect((await tableOf(id)).open).toBe(false);
	});
});

describe("a seat", () => {
	test("at a table both players left is free for the next invite", async () => {
		const [red, blu, third] = [
			await onlineUser("red"),
			await onlineUser("blu"),
			await onlineUser("third"),
		];
		const next = await invite(third, blu);
		const old = await openTable(red, blu);
		const long = new Date(Date.now() - 60 * 60_000);
		await LiveTradeModel.updateOne(
			{ _id: old },
			{ $set: { "seen.blu": long, "seen.red": long } }
		);
		await actAtTable(blu, next, { type: "accept" });
		expect((await tableOf(old)).open).toBe(false);
		expect((await tableOf(next)).state.phase).toBe("open");
	});
});

describe("an item taken off the table", () => {
	test("is not shown any more once somebody else has it", async () => {
		const { blu, id, red, row } = await namedHat();
		const itemId = String(row._id);
		await press(blu, id, { itemId, type: "remove_item" });
		const shown = async () => (await readTable(id, red.userId))?.items.length;
		expect(await shown()).toBe(1);
		const third = await onlineUser("third");
		await InventoryItemModel.updateOne(
			{ _id: row._id },
			{ $set: { userId: third.userId } }
		);
		expect(await shown()).toBe(0);
	});
});
