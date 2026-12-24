/// <reference types="bun" />
// What the home page banner reads (#187, #1525): the packet the player took
// and can open there. Also: an opening that fails half way loses no packet.
// Claims, openings and gifts over HTTP: routes/inventory/
// red-packet.routes.test.ts.
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { RED_PACKET_PLAY_SECONDS } from "@hype/contracts/lunar-new-year";
import {
	InventoryItemModel,
	ItemClaimModel,
	LedgerEntryModel,
	ServerPlaytimeModel,
} from "@hype/db";

import { failOnCall } from "../market/testing/failpoint";
import {
	credits,
	currentOwner,
	makeItem,
	setupInventoryDatabase,
} from "./inventory.fixtures";
import { claimRedPacket, RED_PACKET_ITEM, redPacketState } from "./red-packet";
import { applyItem } from "./use";

const FESTIVAL = new Date("2027-02-10T12:00:00Z");
const AFTER = new Date("2027-03-10T12:00:00Z");

setupInventoryDatabase();

beforeAll(async () => {
	// A claim writes in a transaction: its collection has to exist.
	await ItemClaimModel.createCollection();
}, 60_000);

beforeEach(async () => {
	await makeItem({ ...RED_PACKET_ITEM });
	await ServerPlaytimeModel.updateOne(
		{ steamId: currentOwner().steamId },
		{ $set: { total: RED_PACKET_PLAY_SECONDS } },
		{ upsert: true }
	);
});

describe("the red packet the banner can open", () => {
	test("is none before the player took theirs", async () => {
		expect(await redPacketState(currentOwner(), FESTIVAL)).toEqual({
			claimed: false,
			eligible: true,
			packetId: null,
			year: 2027,
		});
	});

	test("is the copy in the inventory once taken", async () => {
		const owner = currentOwner();
		await claimRedPacket(owner, FESTIVAL);
		const copy = await InventoryItemModel.findOne({
			userId: owner.userId,
		}).lean();
		const state = await redPacketState(owner, FESTIVAL);
		expect(state.claimed).toBe(true);
		expect(copy).not.toBeNull();
		expect(state.packetId).toBe(String(copy?._id));
	});

	test("is none again when it was opened or given away", async () => {
		const owner = currentOwner();
		await claimRedPacket(owner, FESTIVAL);
		await InventoryItemModel.deleteMany({ userId: owner.userId });
		expect(await redPacketState(owner, FESTIVAL)).toMatchObject({
			claimed: true,
			packetId: null,
		});
	});

	test("is none outside the festival", async () => {
		const owner = currentOwner();
		await claimRedPacket(owner, FESTIVAL);
		expect((await redPacketState(owner, AFTER)).packetId).toBeNull();
	});
});

describe("opening a red packet", () => {
	test("a failure half way keeps the packet and pays nothing", async () => {
		const owner = currentOwner();
		await claimRedPacket(owner, FESTIVAL);
		const { packetId } = await redPacketState(owner, FESTIVAL);
		const before = await credits();
		// The copy is gone and the balance is up when the ledger row fails.
		const armed = failOnCall(LedgerEntryModel, "insertMany", 1);
		try {
			await expect(applyItem(owner, String(packetId))).rejects.toThrow(
				"failpoint"
			);
		} finally {
			armed.restore();
		}
		expect(await credits()).toBe(before);
		expect((await redPacketState(owner, FESTIVAL)).packetId).toBe(packetId);

		// The packet still opens, and pays now.
		await applyItem(owner, String(packetId));
		expect(await credits()).toBeGreaterThan(before);
		expect((await redPacketState(owner, FESTIVAL)).packetId).toBeNull();
	});
});
