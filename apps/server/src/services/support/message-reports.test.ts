// Reporting a private message (#249): only the player who got it can, staff
// read that message and a few beside it, and each reading is in the staff log.
import {
	afterAll,
	beforeAll,
	describe,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";

import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../testing/db";

process.env.DATABASE_URL = SERVER_TEST_DB_URL;
process.env.JOBS_ENABLED = "false";

const { mongoose, PrivateMessageModel, ServerLogModel } = await import(
	"@hype/db"
);
const { player } = await import("../farm/test-helpers");
const { sendPrivateMessage } = await import("../social/messages/send");
const { getReport } = await import("./player-reports");
const { submitContentReport } = await import("./submissions/reports");

setDefaultTimeout(60_000);

type Player = Awaited<ReturnType<typeof player>>;

const actor = (who: Player, role = "user") => ({
	name: `player ${who.steamId.slice(-4)}`,
	role,
	steamId: who.steamId,
	userId: who.id,
});

const report = (who: Player, targetId: string, role?: string) =>
	submitContentReport(actor(who, role), {
		reason: "This is rude.",
		targetId,
		type: "private_message",
	});

const LETTERS = [
	"one",
	"two",
	"three",
	"four",
	"five",
	"six",
	"seven",
	"eight",
];

/** Eight messages from `from` to `to`; answers their ids. */
async function conversation(from: Player, to: Player) {
	const ids: string[] = [];
	for (const word of [...LETTERS, "nine"]) {
		// biome-ignore lint/performance/noAwaitInLoops: the order is under test
		const sent = await sendPrivateMessage(
			from.userId,
			to.userId,
			`message ${word}`
		);
		ids.push(sent.id);
	}
	return ids;
}

const readings = (id: string) =>
	ServerLogModel.countDocuments({ target: `private_message:${id}` });

beforeAll(async () => {
	if (mongoose.connection.readyState !== 1) {
		await mongoose.connect(SERVER_TEST_DB_URL);
	}
	await resetTestDatabase();
});

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
});

describe("a report on a private message", () => {
	test("shows staff that message and three on each side, and leaves a trace", async () => {
		const [ana, ben, staff] = await Promise.all([player(), player(), player()]);
		const ids = await conversation(ana, ben);
		const id = ids[4] ?? "";
		const { number } = await report(ben, id);
		expect(await readings(id)).toBe(0);

		const detail = await getReport(number, actor(staff, "mod"));
		for (const word of LETTERS.slice(1)) {
			expect(detail.message).toContain(`message ${word}`);
		}
		const all = JSON.stringify(detail);
		expect(all).not.toContain("message one");
		expect(all).not.toContain("message nine");
		expect(detail.message).toContain("This is rude.");
		expect(await readings(id)).toBe(1);
		// Opening it again right away is the same visit.
		await getReport(number, actor(staff, "mod"));
		expect(await readings(id)).toBe(1);
		// Another member of staff has a line of their own.
		await getReport(number, actor(await player(), "admin"));
		expect(await readings(id)).toBe(2);
	});

	test("can only be filed by the player who got it", async () => {
		const [ana, ben, eve] = await Promise.all([player(), player(), player()]);
		const { id } = await sendPrivateMessage(ana.userId, ben.userId, "psst");
		const missing = { status: 404 };
		await expect(report(eve, id)).rejects.toMatchObject(missing);
		await expect(report(eve, id, "root")).rejects.toMatchObject(missing);
		await expect(report(ana, id)).rejects.toMatchObject(missing);
		await report(ben, id);
		await expect(report(ben, id)).rejects.toMatchObject({
			code: "ALREADY_REPORTED",
		});
	});

	test("keeps what was said after the message is gone", async () => {
		const [ana, ben, staff] = await Promise.all([player(), player(), player()]);
		const { id } = await sendPrivateMessage(
			ana.userId,
			ben.userId,
			"gone soon"
		);
		const { number } = await report(ben, id);
		await PrivateMessageModel.deleteOne({ _id: id });
		const detail = await getReport(number, actor(staff, "mod"));
		expect(detail.message).toContain("gone soon");
	});
});
