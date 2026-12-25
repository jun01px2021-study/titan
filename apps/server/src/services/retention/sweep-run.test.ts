// A whole retention run, against the local replica set: the job in "count"
// mode changes nothing and reports exact counts, the switch (off or counting,
// no rule deletes, closes or writes anything), the stats sources it keeps,
// the cap per run, an older cutoff, protected collections, profiles.lastIp
// and a stopped job.
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
} from "bun:test";

import { SERVER_TEST_DB_URL } from "../../testing/db";
import { setTestEnv } from "../../testing/test-env";
import type { RetentionReport } from "./sweep";

setTestEnv({ RETENTION_MODE: "count" });

const {
	ApplicationThreadModel,
	BanModel,
	BanReviewModel,
	BugReportModel,
	ChatMessageModel,
	DeviceSessionModel,
	LedgerEntryModel,
	MapRequestThreadModel,
	mongoose,
	NotificationModel,
	PaymentOrderModel,
	PlayerReportModel,
	ProfileModel,
	RoleLevelModel,
	ServerConnectModel,
	ServerDisconnectModel,
	SessionModel,
	SponsorOrderThreadModel,
	SponsorshipThreadModel,
	SupportReportModel,
	TICKET_STATUS,
	TitaniumRequestModel,
	UserModel,
} = await import("@hype/db");
const { retentionSweep } = await import("../../jobs/pkg-retention");
const { runRetention } = await import("./sweep");
const { ruleName } = await import("./rule");
const { chatMessageRule, RETENTION_RULES, STATS_SOURCE_RULES } = await import(
	"./rules"
);
const { parseRetentionMode } = await import("./switch");
const fixtures = await import("./test-helpers");
const {
	closeRetentionDb,
	daysAgo,
	emptyCollections,
	idAt,
	insertAppeal,
	insertAppealMessage,
	insertApplication,
	insertBan,
	insertChat,
	insertOpenTicket,
	insertReply,
	insertRow,
	insertTicket,
	insertUser,
	openRetentionDb,
	remaining,
	SETUP_TIMEOUT_MS,
} = fixtures;

type Report = Awaited<ReturnType<typeof runRetention>>;

const outcomeOf = (report: Report | unknown, collection: string) =>
	(report as { collections: { collection: string }[] }).collections.find(
		(c) => c.collection === collection
	);

/** Every collection's documents, to compare before and after a run. */
async function snapshot() {
	const { db } = mongoose.connection;
	if (!db) {
		throw new Error("not connected");
	}
	const out: Record<string, unknown[]> = {};
	for (const c of await db.collections()) {
		// biome-ignore lint/performance/noAwaitInLoops: a handful of test collections
		out[c.collectionName] = await c.find({}).sort({ _id: 1 }).toArray();
	}
	return out;
}

const insertProfile = (lastIp?: string) =>
	ProfileModel.collection
		.insertOne({
			credits: 50,
			steamId: fixtures.newSteamId(),
			userId: new mongoose.Types.ObjectId(),
			...(lastIp ? { lastIp } : {}),
		})
		.then((r) => r.insertedId);

/** Run the scheduled job itself; this file sets RETENTION_MODE to "count". */
const runSweepJob = () =>
	retentionSweep.run({
		alert: () => Promise.resolve(),
		log: () => undefined,
		name: retentionSweep.name,
		signal: new AbortController().signal,
		startedAt: new Date(),
		trigger: "manual",
	});

/** One row past its period for every rule of a run, and a profile's lastIp. */
async function seedEveryRule() {
	const player = await insertUser();
	const waiting = await insertUser();
	await insertRow(DeviceSessionModel, daysAgo(100), { ip: "203.0.113.3" });
	const madeAt = daysAgo(1200);
	const cases = [
		BugReportModel,
		PlayerReportModel,
		TitaniumRequestModel,
		// Conversations no application, request or order points at any more.
		ApplicationThreadModel,
		SponsorshipThreadModel,
		SponsorOrderThreadModel,
		MapRequestThreadModel,
	].flatMap((model) => [
		{ model, owner: player, status: TICKET_STATUS.closed },
		{ model, owner: waiting, status: TICKET_STATUS.open },
	]);
	await Promise.all(
		cases.map(({ model, owner, status }, i) =>
			model.collection.insertOne({
				_id: idAt(madeAt),
				category: "General",
				createdAt: madeAt,
				message: "message",
				number: 900_000 + i,
				status,
				steamId: owner.steamId,
				subject: "subject",
				updatedAt: madeAt,
				userId: owner.id,
			})
		)
	);
	await insertReply(await insertTicket(player), player);
	await insertOpenTicket(waiting, 1200);
	const appeal = await insertAppeal(player);
	await insertAppealMessage(appeal.id, player);
	await BanReviewModel.collection.insertOne({
		kind: "appeal",
		requestReason: "please unban me",
		status: "decided",
		ticketNumber: appeal.number,
		userId: player.id,
	});
	await insertApplication(
		player,
		await insertTicket(player, { ref: { id: "hero", type: "application" } }),
		1200,
		{ decidedAt: daysAgo(1200), position: "hero", status: "accepted" }
	);
	await insertProfile("198.51.100.9");
}

/** Per rule, the rows it deleted or closed, or would. */
const rowsByRule = (report: Report | unknown) =>
	Object.fromEntries(
		(report as RetentionReport).collections.map((c) => [
			c.rule,
			c.deleted ?? c.closed ?? c.wouldDelete ?? c.wouldClose,
		])
	);

const quick = { pauseMs: 0 };
/** The chat rule is kept but not run (./rules); these tests use it on purpose. */
const chatOnly = [chatMessageRule];
const withStats = [...STATS_SOURCE_RULES, ...RETENTION_RULES];

beforeAll(() => openRetentionDb(SERVER_TEST_DB_URL), SETUP_TIMEOUT_MS);
afterAll(closeRetentionDb);
beforeEach(emptyCollections);

describe("count mode", () => {
	test("the job in count mode changes nothing and counts exactly", async () => {
		const player = await insertUser();
		const banned = await insertUser();
		await insertBan(banned);
		await insertChat(player, daysAgo(400));
		await insertChat(player, daysAgo(380));
		await insertChat(banned, daysAgo(400));
		await insertChat(player, daysAgo(10));
		await insertRow(NotificationModel, daysAgo(200), {
			recipientId: player.id,
			type: "t",
		});
		await insertRow(DeviceSessionModel, daysAgo(100), { ip: "203.0.113.1" });
		const ticket = await insertTicket(player);
		await insertReply(ticket, player);
		await insertReply(ticket, player);
		await SupportReportModel.collection.insertOne({
			kind: "bug",
			ticketId: ticket,
			type: "Bug",
			userId: player.id,
		});
		await insertProfile("198.51.100.7");
		await insertProfile("198.51.100.8");
		const before = await snapshot();
		const report = await runSweepJob();
		expect(await snapshot()).toEqual(before);
		expect(report).toMatchObject({
			holds: { activeBans: 1, openTickets: 0 },
			lastIp: { remaining: 2 },
			mode: "count",
		});
		// The stats sources are not part of a run.
		expect(outcomeOf(report, "chat_messages")).toBeUndefined();
		expect(outcomeOf(report, "notifications")).toBeUndefined();
		expect(outcomeOf(report, "device_sessions")).toMatchObject({
			wouldDelete: 1,
		});
		expect(outcomeOf(report, "support_tickets")).toMatchObject({
			dependents: { support_replies: 2, support_reports: 1 },
			wouldDelete: 1,
		});
	});
});

describe("the switch", () => {
	const onePerRule = Object.fromEntries(
		RETENTION_RULES.map((rule) => [ruleName(rule), 1])
	);

	test("off, unset or misspelt: with a row due for every rule, nothing changes", async () => {
		await seedEveryRule();
		const before = await snapshot();
		for (const value of [undefined, "", "off", "true", "DELETE", " delete"]) {
			const mode = parseRetentionMode(value);
			// biome-ignore lint/performance/noAwaitInLoops: one run at a time, each compared
			expect(await runRetention({ limits: quick, mode })).toEqual({
				mode: "off",
			});
			expect(await snapshot()).toEqual(before);
		}
	});

	test("only counting: every rule finds its row and nothing changes; deleting takes the same rows", async () => {
		await seedEveryRule();
		const before = await snapshot();
		const counted = await runSweepJob();
		expect(rowsByRule(counted)).toEqual(onePerRule);
		expect(counted).toMatchObject({ lastIp: { remaining: 1 }, mode: "count" });
		expect(await snapshot()).toEqual(before);
		expect(await RoleLevelModel.collection.countDocuments()).toBe(0);
		// The same rows with the switch on, so the checks above prove something.
		const deleted = await runRetention({ limits: quick, mode: "delete" });
		expect(rowsByRule(deleted)).toEqual(onePerRule);
		expect(await snapshot()).not.toEqual(before);
	});
});

describe("stats sources", () => {
	test("a delete run keeps old chat, joins, leaves and notifications", async () => {
		const player = await insertUser();
		const chat = await insertChat(player, daysAgo(3000));
		const rows = await Promise.all([
			insertRow(ServerConnectModel, daysAgo(3000), { steamId: player.steamId }),
			insertRow(ServerDisconnectModel, daysAgo(3000), {
				steamId: player.steamId,
			}),
			insertRow(NotificationModel, daysAgo(3000), {
				recipientId: player.id,
				type: "t",
			}),
		]);
		const device = await insertRow(DeviceSessionModel, daysAgo(3000), {
			ip: "203.0.113.2",
		});
		await runRetention({ limits: quick, mode: "delete" });
		expect(await remaining(ChatMessageModel, [chat])).toEqual([true]);
		expect(await remaining(ServerConnectModel, [rows[0]])).toEqual([true]);
		expect(await remaining(ServerDisconnectModel, [rows[1]])).toEqual([true]);
		expect(await remaining(NotificationModel, [rows[2]])).toEqual([true]);
		expect(await remaining(DeviceSessionModel, [device])).toEqual([false]);
	});
});

describe("delete mode", () => {
	test("stops at the cap per run and goes on next run", async () => {
		const player = await insertUser();
		const ids = await Promise.all(
			[400, 401, 402, 403, 404, 405, 406].map((d) =>
				insertChat(player, daysAgo(d))
			)
		);
		const limits = { batchSize: 2, maxPerRun: 5, pauseMs: 0 };
		const first = await runRetention({
			limits,
			mode: "delete",
			rules: chatOnly,
		});
		expect(outcomeOf(first, "chat_messages")).toMatchObject({
			capReached: true,
			deleted: 5,
		});
		expect(
			(await remaining(ChatMessageModel, ids)).filter(Boolean)
		).toHaveLength(2);
		// The oldest go first.
		expect(await remaining(ChatMessageModel, ids.slice(0, 2))).toEqual([
			true,
			true,
		]);
		const second = await runRetention({
			limits,
			mode: "delete",
			rules: chatOnly,
		});
		expect(outcomeOf(second, "chat_messages")).toMatchObject({ deleted: 2 });
		expect(await ChatMessageModel.collection.countDocuments({})).toBe(0);
	});

	test("an older cutoff deletes only what is older than it", async () => {
		const player = await insertUser();
		const at400 = await insertChat(player, daysAgo(400));
		const at500 = await insertChat(player, daysAgo(500));
		await runRetention({
			cutoffs: { chat_messages: daysAgo(450) },
			limits: quick,
			mode: "delete",
			rules: chatOnly,
		});
		expect(await remaining(ChatMessageModel, [at400, at500])).toEqual([
			true,
			false,
		]);
	});

	test("accounts, sessions, bans, ledger, payments and profiles stay untouched", async () => {
		const player = await insertUser({ createdAt: daysAgo(3000) });
		await insertBan(player, {
			createdAt: daysAgo(3000),
			expiresAt: daysAgo(2000),
			permanent: false,
		});
		await SessionModel.collection.insertOne({
			createdAt: daysAgo(3000),
			expiresAt: daysAgo(-1),
			token: "valid-session",
			updatedAt: daysAgo(3000),
			userId: player.id,
		});
		await LedgerEntryModel.collection.insertOne({
			balanceAfter: 1,
			createdAt: daysAgo(3000),
			currency: "credits",
			delta: 1,
			reason: "test",
			userId: player.id,
		});
		await PaymentOrderModel.collection.insertOne({
			createdAt: daysAgo(3000),
			userId: player.id,
		});
		await insertProfile();
		const protectedModels = [
			UserModel,
			BanModel,
			SessionModel,
			LedgerEntryModel,
			PaymentOrderModel,
			ProfileModel,
		];
		const docs = () =>
			Promise.all(protectedModels.map((m) => m.collection.find({}).toArray()));
		const before = await docs();
		await insertChat(player, daysAgo(3000));
		await runRetention({ limits: quick, mode: "delete", rules: withStats });
		expect(await ChatMessageModel.collection.countDocuments({})).toBe(0);
		expect(await docs()).toEqual(before);
	});

	test("clears profiles.lastIp in capped batches and nothing else", async () => {
		const ids = await Promise.all([
			insertProfile("198.51.100.1"),
			insertProfile("198.51.100.2"),
			insertProfile("198.51.100.3"),
			insertProfile(),
		]);
		const limits = { batchSize: 1, maxPerRun: 2, pauseMs: 0 };
		const first = await runRetention({ limits, mode: "delete" });
		expect("lastIp" in first && first.lastIp).toEqual({
			cleared: 2,
			remaining: 1,
		});
		const second = await runRetention({ limits, mode: "delete" });
		expect("lastIp" in second && second.lastIp).toEqual({
			cleared: 1,
			remaining: 0,
		});
		const after = await ProfileModel.collection
			.find({ _id: { $in: ids } })
			.toArray();
		expect(after).toHaveLength(4);
		for (const profile of after) {
			expect(profile.lastIp).toBeUndefined();
			expect(profile.credits).toBe(50);
		}
	});

	test("a stopped job deletes nothing more", async () => {
		const player = await insertUser();
		const old = await insertChat(player, daysAgo(400));
		const stop = new AbortController();
		stop.abort();
		const report = await runRetention({
			limits: quick,
			mode: "delete",
			rules: chatOnly,
			signal: stop.signal,
		});
		expect(outcomeOf(report, "chat_messages")).toMatchObject({
			deleted: 0,
			stopped: true,
		});
		expect(await remaining(ChatMessageModel, [old])).toEqual([true]);
	});
});
