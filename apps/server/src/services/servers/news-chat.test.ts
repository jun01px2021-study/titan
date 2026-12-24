// Updates told in the game chat (#188): the line, once per update on every
// server that is on, when it starts to show, and never for old ones.
//
// Run: bun test src/services/servers/news-chat.test.ts
import {
	beforeAll,
	beforeEach,
	describe,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";
import {
	GameServerModel,
	mongoose,
	RconCommandModel,
	UpdateEntryModel,
} from "@hype/db";

import { clearGameDb, setupGameTests } from "../game/testing/setup";
import { NEWS_CATCHUP_MS, newsLine, tellNews } from "./news-chat";

setDefaultTimeout(30_000);

const TAG_RE = /\{\w+\}/g;
const plain = (line: string) => line.replace(TAG_RE, "");

const MIN = 60_000;
const DAY = 86_400_000;
const NOTHING = { news: 0, servers: 0 };
const now = new Date();
const at = (ms: number) => new Date(now.getTime() + ms);

/** An update as the staff form stores it, written when it starts by default. */
const item = (
	title: string,
	startsAt: Date,
	{
		createdAt = startsAt,
		endsAt = at(7 * DAY),
		...more
	}: {
		createdAt?: Date;
		endsAt?: Date;
		game?: null;
		hidden?: boolean;
		toldAt?: Date;
	} = {}
) => {
	const { toldAt, ...row } = more;
	const slug = title.toLowerCase().replaceAll(" ", "-");
	return UpdateEntryModel.collection.insertOne({
		createdAt,
		date: startsAt,
		game: { endsAt, startsAt, ...(toldAt ? { toldAt } : {}) },
		slug,
		source: { id: slug, kind: "titan", url: `/updates/${slug}` },
		summary: title,
		title,
		type: "update",
		...row,
	});
};

const lines = async () =>
	(await RconCommandModel.find().sort({ _id: 1 }).lean()).map(({ command }) =>
		plain(command)
	);

beforeAll(async () => {
	await setupGameTests(["GameServer", "RconCommand", "UpdateEntry"]);
}, 120_000);

beforeEach(async () => {
	await clearGameDb();
	await GameServerModel.collection.insertMany(
		["a", "b", "off"].map((name) => ({
			_id: new mongoose.Types.ObjectId(),
			address: `${name}.test:27015`,
			enabled: name !== "off",
			name,
		}))
	);
});

describe("the chat line", () => {
	test("has the headline and how to read it", () => {
		expect(plain(newsLine([{ title: "New map!" }]))).toBe(
			"Update: New map! (type !news to read more)"
		);
	});

	test("two are named, the rest counted, and it fits in the chat", () => {
		const long = { title: "雪".repeat(200) };
		expect(
			plain(newsLine([{ title: "One" }, { title: "Two" }, long, long]))
		).toBe("Update: One, Two and 2 more (type !news to read more)");
		expect(Buffer.byteLength(plain(newsLine([long])))).toBeLessThan(220);
	});
});

test("an update that starts is told once on every server that is on", async () => {
	await item("New map", at(-MIN));
	const runs = await Promise.all([tellNews(now), tellNews(now)]);
	expect(runs.map(({ news }) => news).sort()).toEqual([0, 1]);
	expect(await tellNews(at(MIN))).toEqual(NOTHING);
	const line = "sm_ga_chat Update: New map (type !news to read more)";
	expect(await lines()).toEqual([line, line]);
	// An edit of one that was told is no news.
	await UpdateEntryModel.updateOne(
		{ title: "New map" },
		{ $set: { "game.startsAt": now, title: "New maps" } }
	);
	expect(await tellNews(at(MIN))).toEqual(NOTHING);
});

test("a scheduled update is told when it starts, not before", async () => {
	await item("Later", at(DAY), { createdAt: at(-DAY) });
	expect(await tellNews(now)).toEqual(NOTHING);
	expect(await tellNews(at(DAY))).toEqual({ news: 1, servers: 2 });
});

test("old, moved, ended, hidden and deleted ones and those not in game stay quiet", async () => {
	await item("Old", at(-NEWS_CATCHUP_MS - MIN));
	await item("Moved", at(-MIN), { toldAt: at(-MIN) });
	await item("Hidden", at(-MIN), { hidden: true });
	await item("Site only", at(-MIN), { game: null });
	await item("Ended", at(-2 * MIN), { endsAt: at(-MIN) });
	const { insertedId } = await item("Deleted", at(-MIN));
	await UpdateEntryModel.deleteOne({ _id: insertedId });
	expect(await tellNews(now)).toEqual(NOTHING);
	expect(await lines()).toEqual([]);
});

test("a start in the past is told when it was written just now", async () => {
	await item("Backdated", at(-DAY), { createdAt: at(-MIN) });
	expect(await tellNews(now)).toEqual({ news: 1, servers: 2 });
});
