// Global chat to and from the Discord chat channel (titantf/titan#194), through
// the bot's API (routes/discord-chat.ts): who a Discord member is in chat, what
// is stored and what is refused, and which lines go to Discord.
import { afterAll, beforeEach, describe, expect, test } from "bun:test";

import { SERVER_TEST_DB_URL } from "../../testing/db";
import {
	bootBotApi,
	type CallOptions,
	ID,
	sha256,
	TOKEN_HASHES,
} from "../discord-bot/test-helpers";

process.env.DATABASE_URL = SERVER_TEST_DB_URL;
process.env.JOBS_ENABLED = "false";
process.env.DISCORD_BOT_API_TOKEN_SHA256 = TOKEN_HASHES;

const { BanModel, ChatMessageModel, GLOBAL_CHAT_CHANNEL, RateLimitModel } =
	await import("@hype/db");
const { stopChatFeed } = await import("./live/feed");
const { markNetworkGag } = await import("./network-gags");
const { discordLineId, listenForDiscord, plainLine } = await import(
	"./discord-bridge"
);
const { call, eventFor, steamIds, userIds } = await bootBotApi();

afterAll(() => stopChatFeed());

beforeEach(async () => {
	await Promise.all([
		BanModel.deleteMany({}),
		ChatMessageModel.deleteMany({}),
		RateLimitModel.deleteMany({}),
	]);
});

const DISCORD_EPOCH = 1_420_070_400_000;
let seq = 0;
/** A Discord message id, sent `ago` milliseconds ago. */
const messageId = (ago = 0): string => {
	seq += 1;
	const at = BigInt(Date.now() - ago - DISCORD_EPOCH);
	return String(at * 4_194_304n + BigInt(seq));
};

/** What a member writes in the channel; the answer's `result`. */
const say = async (
	discordId: string,
	text: string,
	extra: { id?: string; requestId?: string } = {}
) => {
	const options: CallOptions = {
		body: {
			discordId,
			messageId: extra.id ?? messageId(),
			name: "Kiwi [SG]",
			text,
		},
		method: "POST",
		requestId: extra.requestId,
	};
	const { body, status } = await call("/chat/post", options);
	expect(status).toBe(200);
	return body.result;
};

const stored = () => ChatMessageModel.find({}).sort({ _id: 1 }).lean();

/** A line of global chat, as a game server or the website stores it. */
const globalLine = (extra: Record<string, unknown>) =>
	ChatMessageModel.create({
		channel: GLOBAL_CHAT_CHANNEL,
		global: true,
		message: "hello",
		steamId: steamIds.Bravo,
		web: true,
		...extra,
	});

describe("plainLine", () => {
	test("one line without colour codes", () => {
		expect(plainLine("\u0007FF0000red\u0001 \n and \u000812345678x", 50)).toBe(
			"red and x"
		);
		expect(plainLine("  \u0003 ", 50)).toBe("");
	});
});

describe("Discord to global chat", () => {
	test("only a member who shares the link appears as their titan player", async () => {
		for (const id of [ID.nobody, ID.alpha, ID.hidden, ID.bravo]) {
			// biome-ignore lint/performance/noAwaitInLoops: one after the other
			expect(await say(id, `from ${id}`)).toBe("posted");
		}
		const rows = new Map((await stored()).map((row) => [row.message, row]));
		for (const id of [ID.nobody, ID.alpha, ID.hidden]) {
			const row = rows.get(`from ${id}`);
			expect(row?.steamId).toBe(`discord:${sha256(id).slice(0, 16)}`);
			expect(row?.userId ?? null).toBeNull();
			expect(row).toMatchObject({
				channel: GLOBAL_CHAT_CHANNEL,
				discordName: "Kiwi [SG]",
				global: true,
				serverName: "Discord",
			});
		}
		const shared = rows.get(`from ${ID.bravo}`);
		expect(shared?.steamId).toBe(steamIds.Bravo);
		expect(String(shared?.userId)).toBe(userIds.Bravo);
	});

	test("the same message twice is one line; codes, commands and old messages", async () => {
		const id = messageId();
		expect(await say(ID.nobody, "\u0007FF0000hi\u0001 all", { id })).toBe(
			"posted"
		);
		expect(await say(ID.nobody, "hi all", { id })).toBe("duplicate");
		expect(await say(ID.nobody, "!rtv")).toBe("empty");
		expect(await say(ID.nobody, "\u0003 ")).toBe("empty");
		expect(await say(ID.nobody, "old", { id: messageId(90_000) })).toBe("late");
		const rows = await stored();
		expect(rows.map((row) => row.message)).toEqual(["hi all"]);
		expect(String(rows[0]?._id)).toBe(String(discordLineId(id)));
	});

	test("a ban or a gag of the linked player holds, shared or not", async () => {
		await markNetworkGag(steamIds.Bravo, { marks: ["gag"], on: true });
		expect(await say(ID.bravo, "gagged")).toBe("refused");
		await BanModel.create({
			permanent: true,
			reason: "test",
			steamId: steamIds.Alpha,
		});
		expect(await say(ID.alpha, "banned")).toBe("refused");
		expect(await stored()).toEqual([]);
	});

	test("too many lines of one member are left out", async () => {
		const results: (string | undefined)[] = [];
		for (let i = 0; i < 6; i += 1) {
			// biome-ignore lint/performance/noAwaitInLoops: one after the other
			results.push(await say(ID.nobody, `line ${i}`));
		}
		expect(results.filter((r) => r === "posted")).toHaveLength(5);
		expect(results.at(-1)).toBe("limited");
		expect(await say(ID.bravo, "someone else")).toBe("posted");
	});

	test("a message deleted in Discord leaves global chat", async () => {
		const id = messageId();
		await say(ID.nobody, "oops", { id });
		await globalLine({ message: "stays" });
		const { body } = await call("/chat/delete", {
			body: { messageIds: [id, messageId()] },
			method: "POST",
		});
		expect(body.removed).toBe(1);
		expect((await stored()).map((row) => row.message)).toEqual(["stays"]);
	});

	test("needs the bot's token, and the request log names nobody", async () => {
		const { status } = await call("/chat/post", {
			body: {
				discordId: ID.nobody,
				messageId: messageId(),
				name: "x",
				text: "x",
			},
			method: "POST",
			token: "x".repeat(40),
		});
		expect(status).toBe(401);
		await say(ID.nobody, "a private word", { requestId: "chat-post-log" });
		const entry = JSON.stringify(await eventFor("chat-post-log"));
		expect(entry).toContain("posted");
		for (const secret of [ID.nobody, "a private word", "Kiwi"]) {
			expect(entry).not.toContain(secret);
		}
	});
});

describe("global chat to Discord", () => {
	/** The cursor of now. */
	const start = async () => {
		const { body, status } = await call("/chat/listen", {
			body: {},
			method: "POST",
		});
		expect(status).toBe(200);
		expect(body.lines).toEqual([]);
		return body.cursor as string;
	};

	test("global lines come out as safe text, lines from Discord do not", async () => {
		const cursor = await start();
		await say(ID.bravo, "from Discord");
		await globalLine({ global: false, message: "one server only" });
		await globalLine({ message: "\u0007FF0000@everyone **hi**" });
		const { cursor: next, lines } = await listenForDiscord({
			cursor,
			wait: 5000,
		});
		expect(lines).toHaveLength(1);
		const [first] = lines;
		expect(first?.line).toStartWith("**Web** Bravo: ");
		expect(first?.line).toContain("everyone");
		expect(first?.line).not.toContain("**hi**");
		expect(first?.line).not.toContain("FF0000");
		const after = await listenForDiscord({ cursor: next, wait: 50 });
		expect(after.lines).toEqual([]);
	});

	test("a gagged player's website lines stay out", async () => {
		await markNetworkGag(steamIds.Bravo, { marks: ["gag"], on: true });
		const cursor = await start();
		await globalLine({ message: "quiet" });
		const { lines } = await listenForDiscord({ cursor, wait: 500 });
		expect(lines).toEqual([]);
	});
});
