// A rule that fails, against the local replica set: the rules before and after
// it and the last step still run, the failure is logged with the rule's name,
// and the run, and so the job, still counts as failed.
import {
	afterAll,
	afterEach,
	beforeAll,
	beforeEach,
	describe,
	expect,
	type Mock,
	spyOn,
	test,
} from "bun:test";
import {
	ChatMessageModel,
	DeviceSessionModel,
	JobRunModel,
	ProfileModel,
	ServerConnectModel,
} from "@hype/db";
import { log } from "evlog";

import { runJob } from "../../jobs/runner";
import { defineJob } from "../../jobs/types";
import { SERVER_TEST_DB_URL } from "../../testing/db";
import type { RetentionRule } from "./rule";
import { chatMessageRule, deviceSessionRule, serverConnectRule } from "./rules";
import {
	type RetentionOptions,
	RetentionRunError,
	runRetention,
} from "./sweep";
import {
	closeRetentionDb,
	daysAgo,
	emptyCollections,
	insertChat,
	insertRow,
	insertUser,
	openRetentionDb,
	remaining,
	SETUP_TIMEOUT_MS,
} from "./test-helpers";

/** Finds its rows, then fails to delete them. */
const failsToDelete: RetentionRule = {
	...serverConnectRule,
	name: "broken_delete",
	remove: () => Promise.reject(new Error("disk full")),
};
/** Fails before it reads a row, like a rule whose holds cannot be read. */
const failsToRead: RetentionRule = {
	...serverConnectRule,
	name: "broken_read",
	notHeld: () => Promise.reject(new Error("no primary")),
};

const options: RetentionOptions = {
	limits: { pauseMs: 0 },
	mode: "delete",
	rules: [chatMessageRule, failsToDelete, failsToRead, deviceSessionRule],
};

/** The error a run ends with. */
async function failedRun(run: RetentionOptions): Promise<RetentionRunError> {
	const error = await runRetention(run).then(
		() => null,
		(reason: unknown) => reason
	);
	expect(error).toBeInstanceOf(RetentionRunError);
	return error as RetentionRunError;
}

/** A row due for each rule above, and a profile with lastIp. */
async function seed() {
	const player = await insertUser();
	const chat = await insertChat(player, daysAgo(400));
	const connect = await insertRow(ServerConnectModel, daysAgo(400), {
		steamId: player.steamId,
	});
	const device = await insertRow(DeviceSessionModel, daysAgo(100), {
		ip: "203.0.113.4",
	});
	await ProfileModel.collection.insertOne({
		lastIp: "198.51.100.4",
		steamId: player.steamId,
		userId: player.id,
	});
	return { chat, connect, device };
}

let logged: Mock<typeof log.error>;

/** The failed-rule events logged so far in this test. */
const failuresLogged = () =>
	logged.mock.calls
		.map(([event]) => event as unknown as Record<string, unknown>)
		.filter((event) => event?.action === "retention.rule_failed");

beforeAll(() => openRetentionDb(SERVER_TEST_DB_URL), SETUP_TIMEOUT_MS);
afterAll(closeRetentionDb);
beforeEach(async () => {
	await emptyCollections();
	logged = spyOn(log, "error");
});
afterEach(() => {
	logged.mockRestore();
});

describe("a rule that fails", () => {
	test("the rules around it and the last step still run; its own rows stay", async () => {
		const { chat, connect, device } = await seed();
		const { report } = await failedRun(options);
		expect(await remaining(ChatMessageModel, [chat])).toEqual([false]);
		expect(await remaining(ServerConnectModel, [connect])).toEqual([true]);
		expect(await remaining(DeviceSessionModel, [device])).toEqual([false]);
		expect(
			report.collections.map(({ deleted, rule }) => [rule, deleted])
		).toEqual([
			["chat_messages", 1],
			["device_sessions", 1],
		]);
		expect(report.lastIp).toEqual({ cleared: 1, remaining: 0 });
	});

	test("each failure is logged with the rule's name and named by the error", async () => {
		await seed();
		const error = await failedRun(options);
		expect(failuresLogged()).toMatchObject([
			{
				error: { message: "disk full" },
				mode: "delete",
				rule: "broken_delete",
			},
			{ error: { message: "no primary" }, mode: "delete", rule: "broken_read" },
		]);
		expect(error.failures.map(({ rule }) => rule)).toEqual([
			"broken_delete",
			"broken_read",
		]);
		expect(error.message).toContain("broken_delete: disk full");
		expect(error.message).toContain("broken_read: no primary");
	});

	test("a counting run goes on and fails the same way", async () => {
		const { chat, device } = await seed();
		const { report } = await failedRun({ ...options, mode: "count" });
		// Counting never calls `remove`, so only the failed read is missing.
		expect(report.collections.map(({ rule }) => rule)).toEqual([
			"chat_messages",
			"broken_delete",
			"device_sessions",
		]);
		expect(await remaining(ChatMessageModel, [chat])).toEqual([true]);
		expect(await remaining(DeviceSessionModel, [device])).toEqual([true]);
	});

	test("the job is reported as failed, with the rule's name", async () => {
		await seed();
		const job = defineJob({
			name: "test-retention-failure",
			run: () => runRetention(options),
			schedule: "0 0 * * *",
		});
		const result = await runJob(job, "manual");
		expect(result).toMatchObject({ ran: true, status: "error" });
		const row = await JobRunModel.findOne({ name: job.name }).lean();
		expect(row?.lastStatus).toBe("error");
		expect(row?.lastError).toContain("broken_delete");
		expect(row?.lastError).toContain("broken_read");
	});
});
