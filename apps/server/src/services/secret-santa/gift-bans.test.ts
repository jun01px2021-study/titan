// Bans and the Secret Santa gift: a giver with a site ban, or a Secret Santa
// ban from an earlier year, puts nothing in (the site ban through the shared
// transfer check, ../market/transfer-guard.ts). The recipient's state never
// blocks a giver: the recipient was drawn, not chosen. A recipient with a trade
// ban gets nothing out: the parcel stays closed and goes back in the end, like
// the parcel for a player who deleted their account.
import { beforeEach, describe, expect, test } from "bun:test";

import {
	BanModel,
	mongoose,
	NotificationModel,
	ProfileModel,
	SecretSantaBanModel,
	SecretSantaEntryModel,
	SecretSantaParcelModel,
	TradeBanModel,
} from "@hype/db";

import { giveTestTradeBan } from "../commerce/testing/trade-standing";
import type { SantaActor } from "./common";
import { autoDeliver, openParcel } from "./delivery";
import { finalMatch } from "./matching";
import { wrapGift } from "./parcels";
import {
	dec,
	give,
	inCycleOrder,
	inventoryOf,
	loadEvent,
	makeItem,
	matchedEvent,
	openEvent,
	setupSantaDb,
	wipe,
} from "./test-helpers";
import { buildState } from "./views";

setupSantaDb();
beforeEach(async () => {
	await wipe();
	await BanModel.deleteMany({});
	await TradeBanModel.deleteMany({});
});

const banRow = (who: SantaActor) =>
	BanModel.create({
		lengthSeconds: 0,
		permanent: true,
		reason: "Cheating",
		steamId: who.steamId,
	});

describe("the gift and site bans", () => {
	test("a banned giver wraps nothing; a banned recipient does not block the giver", async () => {
		const { players } = await matchedEvent(3);
		const [a, b] = (await inCycleOrder(players)) as [SantaActor, SantaActor];
		await SecretSantaParcelModel.deleteMany({});
		const mine = await give(a, await makeItem());
		const gift = { card: "", items: mine, paper: "kraft" as const };
		const row = await banRow(a);
		await expect(wrapGift(a, gift, dec(15))).rejects.toMatchObject({
			code: "BANNED",
			status: 403,
		});
		expect(await inventoryOf(a)).toHaveLength(1);
		expect(await SecretSantaParcelModel.countDocuments({})).toBe(0);
		// `a` gives to `b`: a ban of `b` leaves `a` free to change the gift.
		await BanModel.deleteOne({ _id: row._id });
		await banRow(b);
		await wrapGift(a, gift, dec(15));
		expect(await SecretSantaParcelModel.countDocuments({ live: true })).toBe(1);
	});

	test("a recipient with a trade ban: the parcel stays closed, then goes back to its giver", async () => {
		const { event, players } = await matchedEvent(3);
		const [a, b, c] = (await inCycleOrder(players)) as [
			SantaActor,
			SantaActor,
			SantaActor,
		];
		await finalMatch(event._id, dec(24, 23));
		await giveTestTradeBan(new mongoose.Types.ObjectId(b.userId), b.steamId);
		await expect(openParcel(b, dec(25))).rejects.toMatchObject({
			code: "TRADE_BANNED",
			status: 403,
		});
		// `b` gives to `c`, who did nothing and gets the gift.
		await openParcel(c, dec(25));
		expect(await inventoryOf(c)).toHaveLength(1);
		const after = new Date(Date.UTC(2027, 0, 24));
		expect(await autoDeliver(event._id, after)).toEqual({
			delivered: 1,
			failed: 0,
		});
		expect(await inventoryOf(b)).toHaveLength(0);
		// Their own gift is back, next to the one they were given.
		expect(await inventoryOf(a)).toHaveLength(2);
		expect((await loadEvent()).deliveredAt).toEqual(after);
		expect(
			await NotificationModel.countDocuments({
				recipientId: a.userId,
				type: "santa.refused",
			})
		).toBe(1);
		// The page tells the giver, and shows nothing for the recipient.
		expect((await buildState(a, after)).viewer?.outgoing).toMatchObject({
			returnedReason: "refused",
			state: "returned",
		});
		expect((await buildState(b, after)).viewer?.incoming).toBeNull();
	});

	test("a recipient who deleted their account: the gift goes back to its giver, once", async () => {
		const { event, players } = await matchedEvent(3);
		const [a, b, c] = (await inCycleOrder(players)) as [
			SantaActor,
			SantaActor,
			SantaActor,
		];
		await finalMatch(event._id, dec(24, 23));
		// What the deletion removes (../core/account-data): the parcels stay.
		await ProfileModel.deleteOne({ userId: b.userId });
		await SecretSantaEntryModel.deleteOne({ userId: b.userId });
		const after = new Date(Date.UTC(2027, 0, 24));
		// `b`'s own gift still reaches `c`, and `a` gets the one from `c`.
		expect(await autoDeliver(event._id, after)).toEqual({
			delivered: 2,
			failed: 0,
		});
		expect(await autoDeliver(event._id, after)).toEqual({
			delivered: 0,
			failed: 0,
		});
		expect(await inventoryOf(a)).toHaveLength(2);
		expect(await inventoryOf(b)).toHaveLength(0);
		expect(await inventoryOf(c)).toHaveLength(1);
		expect((await loadEvent()).deliveredAt).toEqual(after);
		expect(
			await NotificationModel.countDocuments({
				recipientId: a.userId,
				type: "santa.refused",
			})
		).toBe(1);
	});

	test("an active Secret Santa ban from an earlier year blocks joining; a lifted or expired one does not", async () => {
		const { players } = await openEvent(1);
		const [a] = players as [SantaActor];
		const mine = await give(a, await makeItem());
		const gift = { card: "", items: mine, paper: "kraft" as const };
		const ban = await SecretSantaBanModel.create({
			eventId: new SecretSantaBanModel()._id,
			expiresAt: dec(31),
			steamId: a.steamId,
			userId: a.userId,
			year: 2025,
		});
		await expect(wrapGift(a, gift, dec(15))).rejects.toMatchObject({
			code: "SANTA_BANNED",
			status: 403,
		});
		await SecretSantaBanModel.updateOne(
			{ _id: ban._id },
			{ $set: { liftedAt: dec(15), liftReason: "Appeal" } }
		);
		await wrapGift(a, gift, dec(15, 1));
		expect(await SecretSantaParcelModel.countDocuments({ live: true })).toBe(1);
	});
});
