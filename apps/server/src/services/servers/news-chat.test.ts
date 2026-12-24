// News told in the game chat (#188): the line, once per item on every server
// that is on, when the item starts to show, and never for old news.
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
	ServerNewsModel,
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

/** An item as the staff page stores it, written when it starts by default. */
const item = (
	title: string,
	startsAt: Date,
	more: { createdAt?: Date; endsAt?: Date; legacyId?: number } = {}
) =>
	ServerNewsModel.collection.insertOne({
		createdAt: startsAt,
		endsAt: at(7 * DAY),
		startsAt,
		title,
		...more,
	});

const lines = async () =>
	(await RconCommandModel.find().sort({ _id: 1 }).lean()).map(({ command }) =>
		plain(command)
	);

beforeAll(async () => {
	await setupGameTests(["GameServer", "RconCommand", "ServerNews"]);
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
			"News: New map! (type !news to read more)"
		);
	});

	test("two are named, the rest counted, and it fits in the chat", () => {
		const long = { title: "雪".repeat(200) };
		expect(
			plain(newsLine([{ title: "One" }, { title: "Two" }, long, long]))
		).toBe("News: One, Two and 2 more (type !news to read more)");
		expect(Buffer.byteLength(plain(newsLine([long])))).toBeLessThan(220);
	});
});

test("an item that starts is told once on every server that is on", async () => {
	await item("New map", at(-MIN));
	const runs = await Promise.all([tellNews(now), tellNews(now)]);
	expect(runs.map(({ news }) => news).sort()).toEqual([0, 1]);
	expect(await tellNews(at(MIN))).toEqual(NOTHING);
	const line = "sm_ga_chat News: New map (type !news to read more)";
	expect(await lines()).toEqual([line, line]);
	// An edit of an item that was told is no news.
	await ServerNewsModel.updateOne(
		{ title: "New map" },
		{ $set: { startsAt: now, title: "New maps" } }
	);
	expect(await tellNews(at(MIN))).toEqual(NOTHING);
});

test("a scheduled item is told when it starts, not before", async () => {
	await item("Later", at(DAY), { createdAt: at(-DAY) });
	expect(await tellNews(now)).toEqual(NOTHING);
	expect(await tellNews(at(DAY))).toEqual({ news: 1, servers: 2 });
});

test("old, imported, ended and deleted news stays quiet", async () => {
	await item("Old", at(-NEWS_CATCHUP_MS - MIN));
	await item("Imported", at(-MIN), { legacyId: 1 });
	await item("Ended", at(-2 * MIN), { endsAt: at(-MIN) });
	const { insertedId } = await item("Deleted", at(-MIN));
	await ServerNewsModel.deleteOne({ _id: insertedId });
	expect(await tellNews(now)).toEqual(NOTHING);
	expect(await lines()).toEqual([]);
});

test("a start in the past is told when the item was written just now", async () => {
	await item("Backdated", at(-DAY), { createdAt: at(-MIN) });
	expect(await tellNews(now)).toEqual({ news: 1, servers: 2 });
});
