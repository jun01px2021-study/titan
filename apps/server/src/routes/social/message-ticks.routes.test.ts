// HTTP checks of read ticks, emotes and mentions in private messages (#249):
// who sees that a message was read, that the setting works both ways without
// a hint about whose it is, and that nothing about a hidden read is stored.
import {
	afterAll,
	beforeAll,
	describe,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";
import type {
	Conversation,
	ConversationPage,
	SentPrivateMessage,
} from "@hype/contracts/private-messages";
import {
	ConversationModel,
	EmoteModel,
	mongoose,
	NotificationModel,
	PrivateMessageModel,
	ProfileModel,
} from "@hype/db";
import { Hono } from "hono";

import type { AppEnv } from "../../lib/http";
import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../testing/db";

process.env.DATABASE_URL = SERVER_TEST_DB_URL;
process.env.JOBS_ENABLED = "false";
const { onError } = await import("../../lib/http");
const { blockRoutes } = await import("./blocks");
const { messageRoutes } = await import("./messages");
const { savePlayerSettings } = await import(
	"../../services/core/player-settings"
);
const { player } = await import("../../services/farm/test-helpers");

setDefaultTimeout(60_000);

type Player = Awaited<ReturnType<typeof player>>;
interface Card {
	steamId: string;
}

const app = new Hono<AppEnv>();
app.use(async (c, next) => {
	c.set("user", {
		banned: false,
		id: c.req.header("x-test-user"),
		role: "user",
	} as unknown as NonNullable<AppEnv["Variables"]["user"]>);
	await next();
});
app.route("/api/social/blocks", blockRoutes);
app.route("/api/social/messages", messageRoutes);
app.onError(onError);

async function call<T>(
	method: "GET" | "POST" | "PUT",
	path: string,
	user: Player,
	body?: unknown
): Promise<T> {
	const res = await app.request(`/api/social${path}`, {
		body: method === "GET" ? undefined : JSON.stringify(body),
		headers: {
			"content-type": "application/json",
			"idempotency-key": crypto.randomUUID(),
			"x-test-user": user.id,
		},
		method,
	});
	expect(res.status).toBe(200);
	return (await res.json()) as T;
}

const write = (
	from: Player,
	to: Player,
	text: string,
	mentions?: readonly string[]
) =>
	call<SentPrivateMessage>("POST", `/messages/${to.steamId}`, from, {
		text,
		...(mentions ? { mentions } : {}),
	});

const read = (who: Player, other: Player) =>
	call<Conversation<Card>>("GET", `/messages/${other.steamId}`, who);

const inbox = (who: Player) =>
	call<ConversationPage<Card>>("GET", "/messages", who);

const seen = (who: Player, other: Player, seq: number) =>
	call<{ unread: number }>("PUT", `/messages/${other.steamId}/read`, who, {
		seq,
	});

const block = (who: Player, other: Player, blocked: boolean) =>
	call("PUT", `/blocks/${other.steamId}`, who, { blocked });

async function setTicks(who: Player, readTicks: boolean) {
	const profile = await ProfileModel.findOne({ userId: who.userId }, { _id: 1 })
		.orFail()
		.lean();
	await savePlayerSettings(profile._id, { readTicks });
}

/** For each message, newest first: whether it shows as read. */
const ticks = async (who: Player, other: Player) =>
	(await read(who, other)).items.map((item) => item.readAt !== undefined);

/** Everything stored about a read where the sender's answers come from. */
async function storedReads(sender: Player, reader: Player) {
	const [row, messages] = await Promise.all([
		ConversationModel.collection.findOne({
			partnerId: reader.userId,
			userId: sender.userId,
		}),
		PrivateMessageModel.collection.countDocuments({
			readAt: { $exists: true },
			recipientId: reader.userId,
			senderId: sender.userId,
		}),
	]);
	return { messages, partnerReadAt: row?.partnerReadAt ?? null };
}

const pair = () => Promise.all([player(), player()]);

beforeAll(async () => {
	if (mongoose.connection.readyState !== 1) {
		await mongoose.connect(SERVER_TEST_DB_URL);
	}
	await resetTestDatabase();
	await Promise.all([
		ConversationModel.init(),
		EmoteModel.init(),
		NotificationModel.init(),
		PrivateMessageModel.init(),
	]);
});

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
});

describe("read ticks", () => {
	test("sent until the other player opens it, then read with the time", async () => {
		const [ana, ben] = await pair();
		await write(ana, ben, "one");
		await write(ana, ben, "two");
		expect(await ticks(ana, ben)).toEqual([false, false]);
		// The list and the conversation itself do not count as reading.
		await inbox(ben);
		await read(ben, ana);
		expect(await ticks(ana, ben)).toEqual([false, false]);

		const before = Date.now();
		await seen(ben, ana, 1);
		expect(await ticks(ana, ben)).toEqual([false, true]);
		await seen(ben, ana, 2);
		const [last] = (await read(ana, ben)).items;
		expect(Date.parse(last?.readAt ?? "")).toBeGreaterThanOrEqual(before);
	});

	test("only the sender sees them", async () => {
		const [ana, ben] = await pair();
		await write(ana, ben, "one");
		await seen(ben, ana, 1);
		expect(await ticks(ana, ben)).toEqual([true]);
		expect(JSON.stringify(await read(ben, ana))).not.toContain("readAt");
	});

	test("off at either player: both only see sent, and nothing is stored", async () => {
		for (const whose of ["reader", "sender"] as const) {
			// biome-ignore lint/performance/noAwaitInLoops: sequential by design
			const [ana, ben] = await pair();
			await setTicks(whose === "reader" ? ben : ana, false);
			await write(ana, ben, "one");
			await write(ben, ana, "two");
			const unread = await seen(ben, ana, 2);
			await seen(ana, ben, 2);
			// The reader's own count works as always.
			expect(unread.unread).toBe(0);
			for (const [viewer, other] of [
				[ana, ben],
				[ben, ana],
			] as const) {
				const page = JSON.stringify(
					// biome-ignore lint/performance/noAwaitInLoops: sequential by design
					await Promise.all([read(viewer, other), inbox(viewer)])
				);
				expect(page).not.toContain("readAt");
				expect(page).not.toContain("readTicks");
				expect(await storedReads(viewer, other)).toEqual({
					messages: 0,
					partnerReadAt: null,
				});
			}
		}
	});

	test("on again they count from then: earlier reads stay hidden", async () => {
		const [ana, ben] = await pair();
		await write(ana, ben, "read while on");
		await seen(ben, ana, 1);
		await setTicks(ben, false);
		await write(ana, ben, "read while off");
		await seen(ben, ana, 2);
		expect(await ticks(ana, ben)).toEqual([false, false]);
		await setTicks(ben, true);
		expect(await ticks(ana, ben)).toEqual([false, false]);
		await write(ana, ben, "read after");
		await seen(ben, ana, 3);
		expect(await ticks(ana, ben)).toEqual([true, false, false]);
	});

	test("none while one of the two blocks the other", async () => {
		const [ana, ben] = await pair();
		await write(ana, ben, "one");
		await write(ana, ben, "two");
		await seen(ben, ana, 1);
		await block(ben, ana, true);
		expect(await ticks(ana, ben)).toEqual([false, false]);
		await seen(ben, ana, 2);
		await block(ben, ana, false);
		// Read during the block: that one never shows.
		expect(await ticks(ana, ben)).toEqual([false, true]);
	});
});

describe("emotes and mentions", () => {
	test("emotes come with the send, the conversation and the inbox", async () => {
		const [ana, ben] = await pair();
		await EmoteModel.create({
			image: "https://example.com/wave.png",
			name: "Wave",
			steamId: ana.steamId,
		});
		const emotes = { wave: "https://example.com/wave.png" };
		const sent = await write(ana, ben, "hi :wave: and :nothing:");
		expect(sent.emotes).toEqual(emotes);
		expect((await read(ben, ana)).emotes).toEqual(emotes);
		expect((await inbox(ben)).emotes).toEqual(emotes);
	});

	test("a picked player is a link, and hears nothing about it", async () => {
		const [ana, ben] = await pair();
		const eve = await player();
		await ProfileModel.updateOne(
			{ userId: eve.userId },
			{ $set: { name: "Eve of Dustbowl" } }
		);
		const sent = await write(ana, ben, "ask @Eve of Dustbowl about it", [
			eve.steamId,
		]);
		expect(sent.mentions?.map((m) => m.steamId)).toEqual([eve.steamId]);
		const [item] = (await read(ben, ana)).items;
		expect(item?.mentions).toMatchObject([
			{ name: "Eve of Dustbowl", start: 4, steamId: eve.steamId },
		]);
		expect(
			await NotificationModel.countDocuments({ recipientId: eve.userId })
		).toBe(0);
	});
});
