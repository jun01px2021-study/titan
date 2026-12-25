// Numbered agent name tags (#384): the first 100 players of an event, in join
// order, one each, and never a number twice, also with servers at once.
//
// Run: bun test src/services/events/agent-tags.test.ts
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { AGENT_TAGS_TOTAL } from "@hype/contracts/agent-tags";
import {
	EventAgentTagModel,
	EventModel,
	InventoryItemModel,
	mongoose,
	NotificationModel,
	ProfileModel,
	StoreItemModel,
} from "@hype/db";

import type { App } from "../../app";
import { clearGameDb, setupGameTests } from "../game/testing/setup";
import { createSimServer, type SimServer } from "../game/testing/sim";
import {
	AGENT_TAG_FIRST_ID,
	type AgentEvent,
	agentTagItem,
	agentTagsLeft,
	forgetAgentEvents,
	giveAgentTag,
} from "./agent-tags";

const HOUR = 3_600_000;
const ADDRESS = "203.0.113.5:27015";

/** The SteamID (17 digits, or the server turns the join away) of test player `n`. */
const player = (n: number) => `7656119800000${String(5000 + n)}`;
const A = player(1);
const B = player(2);
const C = player(3);

let app: App;

beforeAll(async () => {
	app = await setupGameTests(["EventAgentTag"]);
}, 120_000);

beforeEach(async () => {
	await clearGameDb();
	forgetAgentEvents();
});

/** An event with agent name tags, running now unless told otherwise. */
async function agentEvent(over: Record<string, unknown> = {}) {
	const now = Date.now();
	const event = await EventModel.create({
		endAt: new Date(now + HOUR),
		startAt: new Date(now - HOUR),
		tags: ["agent-tags"],
		title: "Agent Night",
		...over,
	});
	forgetAgentEvents();
	return event;
}

async function join(sim: SimServer, ...steamIds: string[]) {
	for (const steamId of steamIds) {
		sim.connect(steamId);
		// The server takes only two joins more than the player count it was told.
		// biome-ignore lint/performance/noAwaitInLoops: one join after the other is the order under test
		await sim.heartbeat();
		await sim.flush();
	}
}

/** The names of the items a player owns. */
async function items(steamId: string): Promise<string[]> {
	const rows = await InventoryItemModel.find({ steamId }).lean();
	const defs = await StoreItemModel.find({
		_id: { $in: rows.map((r) => r.itemId) },
	}).lean();
	return rows.map(
		(r) => defs.find((d) => String(d._id) === String(r.itemId))?.name ?? "?"
	);
}

/** Every number given out, lowest first. */
const numbers = async () =>
	(await EventAgentTagModel.find().sort({ number: 1 }).lean()).map(
		(row) => row.number
	);

const upTo = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

/** Numbers 1 to `count` of an event, already given to other players. */
const given = (eventId: mongoose.Types.ObjectId, count: number) =>
	EventAgentTagModel.insertMany(
		upTo(count).map((number) => ({
			eventId,
			number,
			steamId: player(1000 + number),
			userId: new mongoose.Types.ObjectId(),
		}))
	);

describe("who gets a name tag", () => {
	test("players are numbered in the order they join, with one notice", async () => {
		const event = await agentEvent();
		const sim = await createSimServer(app);
		await join(sim, B, A, C);
		expect(await items(B)).toEqual(["Name Tag: Agent 001"]);
		expect(await items(A)).toEqual(["Name Tag: Agent 002"]);
		expect(await items(C)).toEqual(["Name Tag: Agent 003"]);
		const profile = await ProfileModel.findOne({ steamId: A }).lean();
		const notices = await NotificationModel.find({
			recipientId: profile?.userId,
			type: "items.found",
		}).lean();
		expect(notices.map((n) => n.message)).toEqual([
			"Name Tag: Agent 002. Joined Agent Night as one of the first 100 players.",
		]);
		expect(await agentTagsLeft(event._id)).toEqual({ left: 97, total: 100 });
	});

	test("a rejoin and another server give no second one", async () => {
		await agentEvent();
		const sim = await createSimServer(app);
		await join(sim, A);
		sim.disconnect(A);
		await join(sim, A);
		const other = await createSimServer(app);
		await join(other, A, B);
		expect(await items(A)).toEqual(["Name Tag: Agent 001"]);
		expect(await items(B)).toEqual(["Name Tag: Agent 002"]);
	});

	test("100 is the last one", async () => {
		const event = await agentEvent();
		await given(event._id, AGENT_TAGS_TOTAL - 1);
		const sim = await createSimServer(app);
		await join(sim, A, B);
		expect(await items(A)).toEqual(["Name Tag: Agent 100"]);
		expect(await items(B)).toEqual([]);
		expect(await numbers()).toEqual(upTo(AGENT_TAGS_TOTAL));
		expect((await agentTagsLeft(event._id)).left).toBe(0);
	});

	test("the next event starts at 1 again", async () => {
		const first = await agentEvent();
		const sim = await createSimServer(app);
		await join(sim, A, B);
		await EventModel.deleteOne({ _id: first._id });
		await agentEvent({ title: "Agent Night 2" });
		sim.disconnect(B);
		await join(sim, B);
		expect((await items(B)).sort()).toEqual([
			"Name Tag: Agent 001",
			"Name Tag: Agent 002",
		]);
	});

	test("the dates of a repeating event share the numbers", async () => {
		const now = Date.now();
		const root = await agentEvent({
			endAt: new Date(now - 24 * HOUR),
			startAt: new Date(now - 25 * HOUR),
		});
		await given(root._id, 4);
		await agentEvent({ parentId: root._id });
		await join(await createSimServer(app), A);
		expect(await items(A)).toEqual(["Name Tag: Agent 005"]);
	});
});

describe("nothing", () => {
	test("without the option", async () => {
		await agentEvent({ tags: ["mge"] });
		await join(await createSimServer(app), A);
		expect(await items(A)).toEqual([]);
		expect(await numbers()).toEqual([]);
	});

	test("before the event, once it is over, and without approval", async () => {
		const now = Date.now();
		await agentEvent({ startAt: new Date(now + HOUR / 2) });
		await agentEvent({ endAt: new Date(now - HOUR / 2) });
		await agentEvent({ pending: true });
		await join(await createSimServer(app), A);
		expect(await items(A)).toEqual([]);
	});

	test("on a community server, or another than the event's", async () => {
		await agentEvent();
		await join(await createSimServer(app, { trust: "community" }), A);
		expect(await items(A)).toEqual([]);
		await EventModel.deleteMany({});
		const sim = await createSimServer(app, { address: ADDRESS });
		await agentEvent({ serverIp: ADDRESS });
		await join(await createSimServer(app), A);
		expect(await items(A)).toEqual([]);
		await join(sim, A);
		expect(await items(A)).toEqual(["Name Tag: Agent 001"]);
	});

	test("once staff switched it off, also when the list is a moment old", async () => {
		const event = await agentEvent();
		const sim = await createSimServer(app);
		await join(sim, A);
		await EventModel.updateOne({ _id: event._id }, { tags: [] });
		await join(sim, B);
		expect(await items(B)).toEqual([]);
	});
});

describe("at the same moment", () => {
	test("two servers never give a number twice or skip one", async () => {
		await agentEvent();
		const sims = await Promise.all([
			createSimServer(app),
			createSimServer(app),
		]);
		for (const n of upTo(10)) {
			sims[n % 2]?.connect(player(n));
		}
		// One player is on both.
		sims[0]?.connect(player(1));
		await Promise.all(sims.map((sim) => sim.heartbeat()));
		await Promise.all(sims.map((sim) => sim.flush({ concurrent: 2 })));
		await Promise.all(sims.map((sim) => sim.drain()));
		expect(await numbers()).toEqual(upTo(10));
		expect(await items(player(1))).toHaveLength(1);
	}, 30_000);

	// Several API processes do not share the queue: only the database decides.
	test("without the queue the unique keys decide", async () => {
		const { _id } = await agentEvent();
		const event: AgentEvent = {
			address: "",
			endsAt: new Date(Date.now() + HOUR),
			id: _id,
			rootId: _id,
			startsAt: new Date(Date.now() - HOUR),
			title: "Agent Night",
		};
		const joins = await Promise.all(
			upTo(6).map(async (n) => {
				const userId = new mongoose.Types.ObjectId();
				const steamId = player(n);
				await ProfileModel.create({ name: `Player ${n}`, steamId, userId });
				return {
					at: new Date(),
					server: { address: ADDRESS, trust: "official" as const },
					steamId,
					userId,
				};
			})
		);
		const got = await Promise.all(
			[...joins, ...joins].map((one) => giveAgentTag(event, one))
		);
		expect(
			got.filter((n) => n !== null).sort((a, b) => Number(a) - Number(b))
		).toEqual(upTo(6));
		expect(await numbers()).toEqual(upTo(6));
		expect(await InventoryItemModel.countDocuments()).toBe(6);
	}, 60_000);
});

test("the item stays with its player and no shop sells it", async () => {
	await agentEvent();
	await join(await createSimServer(app), A);
	expect(
		await StoreItemModel.findOne({ legacyId: AGENT_TAG_FIRST_ID }).lean()
	).toMatchObject({
		isGiftable: false,
		isMarketable: false,
		isTradable: false,
		name: "Name Tag: Agent 001",
		price: 0,
		type: "Limited Name Tag",
	});
	expect(agentTagItem(AGENT_TAGS_TOTAL)).toMatchObject({
		legacyId: 14_500,
		name: "Name Tag: Agent 100",
	});
});
