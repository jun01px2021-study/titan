// Reporting a guild or group message (#1964): only a player who is in the
// chat and can read the message can, staff read that message and a few beside
// it, and each reading is in the staff log. Staff have no other way in.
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

const { BlockModel, GroupMessageModel, mongoose, ServerLogModel } =
	await import("@hype/db");
const { player } = await import("../farm/test-helpers");
const { addPlayers } = await import("../social/groups/adding");
const { leaveGroup } = await import("../social/groups/leave");
const { createGroup } = await import("../social/groups/manage");
const { removeMessage } = await import("../social/groups/moderate");
const { sendGroupMessage } = await import("../social/groups/send");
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
		type: "group_message",
	});

const group = (owner: Player, ...others: Player[]) =>
	createGroup(owner.userId, {
		name: "Night crew",
		players: others.map((who) => who.steamId),
	});

const say = (who: Player, chat: string, text: string) =>
	sendGroupMessage(who.userId, chat, text);

const readings = (id: string) =>
	ServerLogModel.countDocuments({ target: `group_message:${id}` });

const missing = { status: 404 };
const three = () => Promise.all([player(), player(), player()]);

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

describe("a report on a group message", () => {
	test("shows staff that message and three on each side, and leaves a trace", async () => {
		const [ana, ben, staff] = await three();
		const chat = await group(ana, ben);
		const ids: string[] = [];
		const words = "one two three four five six seven eight nine".split(" ");
		for (const word of words) {
			// biome-ignore lint/performance/noAwaitInLoops: the order is under test
			ids.push((await say(ana, chat.id, `message ${word}`)).id);
		}
		const id = ids[4] ?? "";
		const { number } = await report(ben, id);
		expect(await readings(id)).toBe(0);

		const detail = await getReport(number, actor(staff, "mod"));
		for (const word of words.slice(1, 8)) {
			expect(detail.message).toContain(`message ${word}`);
		}
		const all = JSON.stringify(detail);
		expect(all).not.toContain("message one");
		expect(all).not.toContain("message nine");
		expect(detail.message).toContain("This is rude.");
		expect(await readings(id)).toBe(1);
	});

	test("cannot be filed from outside, by staff, or by its sender", async () => {
		const [ana, ben, eve] = await three();
		const chat = await group(ana, ben);
		const { id } = await say(ana, chat.id, "psst");
		await expect(report(eve, id)).rejects.toMatchObject(missing);
		await expect(report(eve, id, "root")).rejects.toMatchObject(missing);
		await expect(report(ana, id)).rejects.toMatchObject(missing);
		await report(ben, id);
		await expect(report(ben, id)).rejects.toMatchObject({
			code: "ALREADY_REPORTED",
		});
	});

	test("cannot be filed about what was said before joining, or after leaving", async () => {
		const [ana, ben, cleo] = await three();
		const chat = await group(ana, ben);
		const old = await say(ana, chat.id, "before cleo");
		await addPlayers(ana.userId, chat.id, [cleo.steamId]);
		await expect(report(cleo, old.id)).rejects.toMatchObject(missing);
		const fresh = await say(ana, chat.id, "with cleo");
		await leaveGroup(ben.userId, chat.id);
		await expect(report(ben, fresh.id)).rejects.toMatchObject(missing);
		// What staff read is no more than the reporter could.
		const { number } = await report(cleo, fresh.id);
		const detail = await getReport(number, actor(await player(), "mod"));
		expect(detail.message).toContain("with cleo");
		expect(JSON.stringify(detail)).not.toContain("before cleo");
	});

	test("leaves out what the reporter does not see", async () => {
		const [ana, ben, cleo] = await three();
		const chat = await group(ana, ben, cleo);
		await BlockModel.create({ blockedId: cleo.userId, blockerId: ben.userId });
		await say(cleo, chat.id, "from a blocked player");
		const gone = await say(ana, chat.id, "taken back");
		await removeMessage(ana.userId, chat.id, gone.id);
		const { id } = await say(ana, chat.id, "the reported one");
		await expect(report(ben, gone.id)).rejects.toMatchObject(missing);
		const { number } = await report(ben, id);
		const all = JSON.stringify(
			await getReport(number, actor(await player(), "mod"))
		);
		expect(all).toContain("the reported one");
		expect(all).not.toContain("from a blocked player");
		expect(all).not.toContain("taken back");
	});

	test("keeps what was said after the message is gone", async () => {
		const [ana, ben, staff] = await three();
		const chat = await group(ana, ben);
		const { id } = await say(ana, chat.id, "gone in a minute");
		const { number } = await report(ben, id);
		await GroupMessageModel.deleteOne({ _id: id });
		const detail = await getReport(number, actor(staff, "mod"));
		expect(detail.message).toContain("gone in a minute");
	});
});
