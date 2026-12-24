// The Expo sender with a mocked client: chunks, tickets and receipts.
import { beforeEach, describe, expect, test } from "bun:test";

import {
	addDevice,
	makeUser,
	mockExpo,
	registerPushSuite,
} from "./push.fixtures";

const { PushTicketModel, PushTokenModel } = await import("@hype/db");
const { checkReceipts, RECEIPT_GIVE_UP_MS, sendPushes, splitByExperience } =
	await import("./sender");

registerPushSuite();

/* ---------------------------------- sender -------------------------------- */

describe("Expo sender", () => {
	beforeEach(async () => {
		await PushTicketModel.deleteMany({});
	});

	test("chunks by 100, stores tickets and prunes DeviceNotRegistered at once", async () => {
		const user = await makeUser();
		const tokens = await Promise.all(
			Array.from({ length: 250 }, () => addDevice(user))
		);
		const dead = new Set(tokens.slice(0, 3));
		const expo = mockExpo({
			ticketFor: (message, index) =>
				dead.has(message.to as string)
					? {
							details: { error: "DeviceNotRegistered" },
							message: "gone",
							status: "error",
						}
					: { id: `r-${message.to}-${index}`, status: "ok" },
		});
		const stats = await sendPushes(
			[
				{
					body: "x".repeat(500),
					data: { type: "test", url: "/trading" },
					title: "Hello",
					tokens,
				},
			],
			expo.client
		);
		expect(expo.chunks.map((c) => c.length)).toEqual([100, 100, 50]);
		expect(stats).toMatchObject({
			messages: 250,
			pruned: 3,
			ticketErrors: 0,
			tickets: 247,
		});
		expect(await PushTicketModel.countDocuments()).toBe(247);
		expect(
			await PushTokenModel.countDocuments({ token: { $in: [...dead] } })
		).toBe(0);
		const [first] = expo.messages;
		expect((first?.body ?? "").length).toBeLessThanOrEqual(178);
		expect(first?.data).toEqual({ type: "test", url: "/trading" });
	});

	test("a failed chunk is skipped, the others still go out", async () => {
		const user = await makeUser();
		const tokens = await Promise.all(
			Array.from({ length: 150 }, () => addDevice(user))
		);
		const expo = mockExpo({ failChunk: 1 });
		const stats = await sendPushes(
			[{ body: "b", data: { type: "t", url: "/" }, title: "t", tokens }],
			expo.client
		);
		expect(stats.failedChunks).toBe(1);
		expect(stats.tickets).toBe(50);
	});

	test("receipts: prune DeviceNotRegistered, drop answered tickets, keep pending ones", async () => {
		const user = await makeUser();
		const [okToken, deadToken, pendingToken] = [
			await addDevice(user),
			await addDevice(user),
			await addDevice(user),
		];
		const old = new Date(Date.now() - 20 * 60_000);
		// Registered before the pushes were sent.
		await PushTokenModel.updateMany(
			{ token: { $in: [okToken, deadToken, pendingToken] } },
			{ $set: { lastUsedAt: new Date(Date.now() - 60 * 60_000) } }
		);
		await PushTicketModel.insertMany([
			{ createdAt: old, receiptId: "ok-1", token: okToken },
			{ createdAt: old, receiptId: "dead-1", token: deadToken },
			{ createdAt: old, receiptId: "pending-1", token: pendingToken },
			{ createdAt: new Date(), receiptId: "fresh-1", token: okToken },
		]);
		const expo = mockExpo({
			receipts: {
				"dead-1": {
					details: { error: "DeviceNotRegistered" },
					message: "gone",
					status: "error",
				},
				"ok-1": { status: "ok" },
			},
		});
		const stats = await checkReceipts({}, expo.client);
		expect(stats).toEqual({
			checked: 2,
			errors: 0,
			expired: 0,
			pending: 1,
			pruned: 1,
		});
		expect(expo.receiptCalls.flat().sort()).toEqual([
			"dead-1",
			"ok-1",
			"pending-1",
		]);
		expect(
			(await PushTicketModel.find().lean()).map((t) => t.receiptId).sort()
		).toEqual(["fresh-1", "pending-1"]);
		expect(await PushTokenModel.exists({ token: deadToken })).toBeNull();
		expect(await PushTokenModel.exists({ token: okToken })).not.toBeNull();
	});

	test("a chunk that mixes Expo projects is split, so nobody else loses the push", async () => {
		const user = await makeUser();
		const tokens = await Promise.all(
			Array.from({ length: 5 }, () => addDevice(user))
		);
		const foreign = tokens[2] ?? "";
		const expo = mockExpo({
			projectOf: (token) =>
				token === foreign ? "@staff/dev-build" : "@titan/app",
		});
		const stats = await sendPushes(
			[{ body: "b", data: { type: "t", url: "/" }, title: "t", tokens }],
			expo.client
		);
		expect(stats.failedChunks).toBe(0);
		expect(stats.tickets).toBe(5);
		expect(stats.messages).toBe(5);
		// The rejected mixed chunk, then one request per project.
		expect(expo.chunks.map((c) => c.length)).toEqual([5, 4, 1]);
		expect(splitByExperience([], new Error("other"))).toBeNull();
	});

	test("a late DeviceNotRegistered never deletes a token registered again since", async () => {
		const user = await makeUser();
		const token = await addDevice(user);
		const sentAt = new Date(Date.now() - 20 * 60_000);
		await PushTicketModel.create({
			createdAt: sentAt,
			receiptId: "late-dead",
			token,
		});
		// The app started again after the push and upserted the same token.
		await PushTokenModel.updateOne(
			{ token },
			{ $set: { lastUsedAt: new Date() } }
		);
		const expo = mockExpo({
			receipts: {
				"late-dead": {
					details: { error: "DeviceNotRegistered" },
					message: "gone",
					status: "error",
				},
			},
		});
		const stats = await checkReceipts({}, expo.client);
		expect(stats.pruned).toBe(0);
		expect(await PushTokenModel.exists({ token })).not.toBeNull();
	});

	test("receipts page through a backlog and drop long-unanswered tickets", async () => {
		const user = await makeUser();
		const token = await addDevice(user);
		const due = new Date(Date.now() - 20 * 60_000);
		await PushTicketModel.insertMany(
			Array.from({ length: 7 }, (_, i) => ({
				createdAt: due,
				receiptId: `page-${i}`,
				token,
			}))
		);
		await PushTicketModel.create({
			createdAt: new Date(Date.now() - RECEIPT_GIVE_UP_MS - 60_000),
			receiptId: "never-answered",
			token,
		});
		const receipts = Object.fromEntries(
			Array.from({ length: 7 }, (_, i) => [
				`page-${i}`,
				{ status: "ok" as const },
			])
		);
		const expo = mockExpo({ receipts });
		const stats = await checkReceipts({ pageSize: 3 }, expo.client);
		// Every due ticket is checked in one run, not just the first page.
		expect(stats.checked).toBe(7);
		expect(stats.expired).toBe(1);
		expect(await PushTicketModel.countDocuments()).toBe(0);
	});
});
