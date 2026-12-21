// Lottery participants list (titantf/titan#1227): totals per player, order,
// privacy masking and a drawn round's winner (local replica set, this
// process's shared hype_test_server_p<pid> database).
import { beforeEach, describe, expect, test } from "bun:test";

import { PRIVATE_PLAYER_NAME } from "@hype/contracts/item-history";
import {
	LotteryItemModel,
	LotteryModel,
	LotteryTicketModel,
	mongoose,
	ProfileModel,
} from "@hype/db";

import { ensureOpenLottery } from "./lottery";
import { byAmount, lotteryParticipants } from "./lottery-participants";
import {
	clearCollections,
	makeUser,
	type Oid,
	setupTestDb,
	type TestUser,
} from "./test-helpers";

setupTestDb("lottery_participants");
beforeEach(clearCollections);

let nextTicket = 0;
const tickets = (lotteryId: Oid, user: TestUser, count: number) =>
	LotteryTicketModel.insertMany(
		Array.from({ length: count }, () => {
			nextTicket += 1;
			return {
				lotteryId,
				steamId: user.steamId,
				ticket: nextTicket,
				userId: user.userId,
			};
		})
	);

const items = (
	lotteryId: Oid,
	user: TestUser,
	prices: number[],
	source: "contribution" | "coinflip" = "contribution"
) =>
	LotteryItemModel.insertMany(
		prices.map((price) => ({
			bankItemId: new mongoose.Types.ObjectId(),
			lotteryId,
			price,
			source,
			steamId: user.steamId,
			userId: user.userId,
		}))
	);

describe("lotteryParticipants", () => {
	test("one row per player, the most item value first, then tickets; house cuts are not counted", async () => {
		const lottery = await ensureOpenLottery();
		const big = await makeUser({}, "big");
		const many = await makeUser({}, "many");
		const few = await makeUser({}, "few");
		const cut = await makeUser({}, "cut");
		await items(lottery._id, big, [500, 250]);
		await tickets(lottery._id, big, 1);
		await tickets(lottery._id, many, 7);
		await tickets(lottery._id, few, 2);
		await items(lottery._id, cut, [900], "coinflip");

		const res = await lotteryParticipants(String(lottery._id), {
			id: few.id,
		});
		expect(res?.total).toBe(3);
		expect(
			res?.items.map((p) => [p.player.name, p.amount, p.items, p.tickets])
		).toEqual([
			["big", 750, 2, 1],
			["many", 0, 0, 7],
			["few", 0, 0, 2],
		]);
		expect(res?.items.map((p) => p.mine)).toEqual([false, false, true]);
		expect(res?.items.every((p) => !p.winner)).toBe(true);
		expect(res?.winner).toBeNull();
		expect(res?.lottery.status).toBe("open");
		expect(res?.items[0]?.player.steamId).toBe(big.steamId);
	});

	test("a private profile is a private player to others, itself to its owner and staff", async () => {
		const lottery = await ensureOpenLottery();
		const hidden = await makeUser({}, "hidden");
		await ProfileModel.updateOne(
			{ userId: hidden.userId },
			{ $set: { "settings.privateProfile": true } }
		);
		await tickets(lottery._id, hidden, 3);
		const id = String(lottery._id);

		const anon = (await lotteryParticipants(id, null))?.items[0];
		expect(anon?.player).toMatchObject({
			avatar: "",
			name: PRIVATE_PLAYER_NAME,
			private: true,
			steamId: null,
		});
		expect(anon?.tickets).toBe(3);

		const own = (await lotteryParticipants(id, { id: hidden.id }))?.items[0];
		expect(own?.player.name).toBe("hidden");
		expect(own?.mine).toBe(true);

		const staff = await makeUser({}, "mod");
		const seen = (await lotteryParticipants(id, { id: staff.id, role: "mod" }))
			?.items[0];
		expect(seen?.player.name).toBe("hidden");
	});

	test("a drawn round names its winner and prize", async () => {
		const lottery = await ensureOpenLottery();
		const a = await makeUser({}, "alpha");
		const b = await makeUser({}, "beta");
		await tickets(lottery._id, a, 2);
		await tickets(lottery._id, b, 5);
		await LotteryModel.updateOne(
			{ _id: lottery._id },
			{
				$set: {
					endedAt: new Date(),
					pot: 1234,
					status: "drawn",
					ticketCount: 7,
					winnerId: a.userId,
					winningTicket: 2,
				},
			}
		);
		const res = await lotteryParticipants(String(lottery._id), null);
		expect(res?.lottery).toMatchObject({
			pot: 1234,
			rolledOver: false,
			status: "drawn",
			ticketCount: 7,
			winningTicket: 2,
		});
		expect(res?.winner?.name).toBe("alpha");
		expect(res?.items.map((p) => [p.player.name, p.winner])).toEqual([
			["beta", false],
			["alpha", true],
		]);
	});

	test("an unknown round is null", async () => {
		expect(
			await lotteryParticipants(String(new mongoose.Types.ObjectId()), null)
		).toBeNull();
	});
});

describe("byAmount", () => {
	test("ties on item value fall to tickets, then to the id", () => {
		const rows = [
			{ amount: 0, items: 0, tickets: 1, userId: "b" },
			{ amount: 0, items: 0, tickets: 1, userId: "a" },
			{ amount: 0, items: 0, tickets: 4, userId: "c" },
			{ amount: 10, items: 1, tickets: 0, userId: "d" },
		].sort(byAmount);
		expect(rows.map((r) => r.userId)).toEqual(["d", "c", "a", "b"]);
	});
});
