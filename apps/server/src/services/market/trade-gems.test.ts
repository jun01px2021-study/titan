// Gems that come from another player are for spending here (#524): a trade and
// a gift give gems that cannot be withdrawn, the giver's own such gems go
// first, and a cancelled offer moves none. An offer on a trade post ends in
// the same trade.
import { describe, expect, test } from "bun:test";
import { ProfileModel } from "@hype/db";

import type { Actor } from "./common";
import {
	giveItem,
	makeItem,
	makeTrader,
	offerInput,
	setupMarketDatabase,
} from "./market.fixtures";
import { getOrCreateSecret } from "./trade-partner";
import { acceptOffer, cancelOffer, sendOffer } from "./trades";

setupMarketDatabase();

const makePlayer = async (
	name: string,
	gems: number,
	gemsWithdrawable: number
): Promise<Actor> => {
	const player = await makeTrader(name, { gems });
	await ProfileModel.updateOne(
		{ userId: player.userId },
		{ $set: { gemsWithdrawable } }
	);
	return player;
};

/** [all gems, the part that can be withdrawn]. */
const partsOf = async ({ userId }: Actor) => {
	const profile = await ProfileModel.findOne({ userId }).lean();
	return [profile?.gems, profile?.gemsWithdrawable];
};

async function setup() {
	const alice = await makePlayer("alice", 100, 60);
	const bob = await makePlayer("bob", 50, 50);
	const item = await makeItem();
	const [hers, his] = await Promise.all([
		giveItem(alice, item._id),
		giveItem(bob, item._id),
	]);
	const secret = await getOrCreateSecret(bob.userId);
	return { alice, bob, hers: String(hers._id), his: String(his._id), secret };
}

describe("gems from another player", () => {
	test("a trade gives gems for spending here, and takes those first", async () => {
		const { alice, bob, his, secret } = await setup();
		const offer = await sendOffer(
			alice,
			offerInput(bob, secret, { myGems: 70, theirItems: [his] })
		);
		await acceptOffer(bob, offer.id);
		expect(await partsOf(alice)).toEqual([30, 30]);
		expect(await partsOf(bob)).toEqual([120, 50]);
	});

	test("gems swapped for gems come back for spending here", async () => {
		const { alice, bob, hers, secret } = await setup();
		const offer = await sendOffer(
			alice,
			offerInput(bob, secret, { myGems: 50, myItems: [hers], theirGems: 50 })
		);
		await acceptOffer(bob, offer.id);
		expect(await partsOf(alice)).toEqual([100, 50]);
		expect(await partsOf(bob)).toEqual([50, 0]);
	});

	test("so do the gems of a gift", async () => {
		const { alice, bob, hers, secret } = await setup();
		const offer = await sendOffer(
			alice,
			offerInput(bob, secret, { gift: true, myGems: 30, myItems: [hers] })
		);
		await acceptOffer(bob, offer.id);
		expect(await partsOf(alice)).toEqual([70, 60]);
		expect(await partsOf(bob)).toEqual([80, 50]);
	});

	test("a cancelled offer leaves both parts as they were", async () => {
		const { alice, bob, his, secret } = await setup();
		const offer = await sendOffer(
			alice,
			offerInput(bob, secret, { myGems: 70, theirItems: [his] })
		);
		await cancelOffer(alice, offer.id);
		expect(await partsOf(alice)).toEqual([100, 60]);
		expect(await partsOf(bob)).toEqual([50, 50]);
	});
});
