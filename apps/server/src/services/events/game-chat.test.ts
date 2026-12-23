// Events told in the game chat (#402): the line, once per event on every
// server that is on, and Christmas Day on the calendar.
//
// Run: bun test src/services/events/game-chat.test.ts
import {
	beforeAll,
	beforeEach,
	describe,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";
import {
	EventAnnouncementModel,
	EventModel,
	GameServerModel,
	mongoose,
	RconCommandModel,
} from "@hype/db";

import { clearGameDb, setupGameTests } from "../game/testing/setup";
import { addChristmasEvent, christmasEventId } from "./christmas-event";
import { eventStartLine } from "./game-chat";
import { reportLiveNow } from "./reports";

setDefaultTimeout(30_000);

const TAG_RE = /\{\w+\}/g;
const plain = (line: string) => line.replace(TAG_RE, "");

beforeAll(async () => {
	await setupGameTests([
		"Event",
		"EventAnnouncement",
		"GameServer",
		"RconCommand",
	]);
}, 120_000);

beforeEach(async () => {
	await clearGameDb();
});

describe("the chat line", () => {
	test("names the event and how to open it", () => {
		expect(plain(eventStartLine([{ title: "Paint the Chat" }]))).toBe(
			"Starting now: Paint the Chat. Type !events or open titan.tf/events"
		);
	});

	test("two are named, the rest counted", () => {
		const titles = (count: number) =>
			["One", "Two", "Three", "Four"]
				.slice(0, count)
				.map((title) => ({ title }));
		expect(plain(eventStartLine(titles(2)))).toContain(": One and Two. ");
		expect(plain(eventStartLine(titles(4)))).toContain(
			": One, Two and 2 more. "
		);
	});

	test("a title can not end the command, add colours or fill the line", () => {
		const line = eventStartLine([
			{ title: 'Fun"; quit // https://evil.example {titangreen}' },
		]);
		for (const bad of [";", '"', "//", "{titangreen}"]) {
			expect(line).not.toContain(bad);
		}
		const long = eventStartLine([
			{ title: "雪".repeat(100) },
			{ title: "x".repeat(120) },
		]);
		expect(Buffer.byteLength(plain(long))).toBeLessThan(220);
		expect(long).not.toContain("\uFFFD");
	});
});

test("an event that starts is told once on every server that is on", async () => {
	const server = (name: string, enabled: boolean) => ({
		_id: new mongoose.Types.ObjectId(),
		address: `${name}.test:27015`,
		enabled,
		name,
	});
	const servers = [server("a", true), server("b", true), server("c", false)];
	await GameServerModel.collection.insertMany(servers);
	await EventModel.create({
		endAt: new Date(Date.now() + 3_600_000),
		rsvpCounts: {},
		startAt: new Date(Date.now() - 30_000),
		title: "Raid night",
	});
	const post = () => Promise.resolve("sent" as const);
	await Promise.all([
		reportLiveNow(new Date(), post),
		reportLiveNow(new Date(), post),
	]);
	await reportLiveNow(new Date(), post);
	const rows = await RconCommandModel.find().lean();
	expect(rows.map((row) => String(row.serverId)).sort()).toEqual(
		servers
			.slice(0, 2)
			.map((s) => String(s._id))
			.sort()
	);
	expect(rows[0]?.command).toStartWith("sm_ga_chat ");
	expect(rows[0]?.command).toContain("Raid night");
	expect(await EventAnnouncementModel.countDocuments({ kind: "live" })).toBe(1);
});

test("Christmas Day is added once, in December, and stays as staff leave it", async () => {
	expect(await addChristmasEvent(new Date("2026-11-30T00:00:00Z"))).toBe(false);
	expect(await addChristmasEvent(new Date("2026-12-26T12:00:00Z"))).toBe(false);
	const now = new Date("2026-12-23T09:00:00Z");
	const added = await Promise.all([
		addChristmasEvent(now),
		addChristmasEvent(now),
	]);
	expect(added.filter(Boolean)).toHaveLength(1);
	const _id = christmasEventId(2026);
	expect((await EventModel.findById(_id).lean())?.startAt).toEqual(
		new Date("2026-12-24T10:00:00Z")
	);
	await EventModel.updateOne({ _id }, { $set: { deleted: true } });
	expect(await addChristmasEvent(now)).toBe(false);
	expect(await EventModel.countDocuments()).toBe(1);
});
