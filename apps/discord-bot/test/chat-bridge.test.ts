// Global chat in a Discord channel (src/chat-bridge.ts): what the bot posts
// there, what it hands to the API and what it leaves alone. No network.
import { describe, expect, test } from "bun:test";

import {
	chatConfig,
	createChatBridge,
	messagesOf,
	plainMessage,
} from "../src/chat-bridge";
import type { DiscordCall } from "../src/discord-queue";
import { Intent } from "../src/intents";
import {
	BOT,
	CHAT,
	fakeDiscord,
	MOD,
	SECRET_TEXT,
	USER,
} from "./guild-fixtures";

const MESSAGE = "100000000000000050";

interface Sent {
	body: unknown;
	path: string;
}

/** The bridge with a fake API (`answers` in turn) and a fake Discord. */
function setup(answers: (Error | object)[] = [], discord = fakeDiscord()) {
	const sent: Sent[] = [];
	const lines: string[] = [];
	const bridge = createChatBridge({
		backend: { baseUrl: "https://api.test", token: "backend-token" },
		botToken: "bot-token",
		channelId: CHAT,
		fetch: (url, init) => {
			sent.push({
				body: JSON.parse(String(init?.body)),
				path: url.replace("https://api.test/api/discord/bot", ""),
			});
			const answer = answers.shift() ?? {};
			return answer instanceof Error
				? Promise.reject(answer)
				: Promise.resolve(Response.json(answer));
		},
		log: (text) => lines.push(text),
		send: discord.send,
		sleep: () => Promise.resolve(),
	});
	return { bridge, discord, lines, sent };
}

const line = (id: string, text = `line ${id}`) => ({ id, line: text });
const contentOf = (call: DiscordCall | undefined) =>
	(call?.body as { content?: string } | undefined)?.content;

const written = (extra: Record<string, unknown> = {}) => ({
	author: { global_name: "Kiwi", id: USER, username: "kiwi_1" },
	channel_id: CHAT,
	content: "hello there",
	id: MESSAGE,
	type: 0,
	...extra,
});

describe("chatConfig", () => {
	test("off without a channel, a channel id only", () => {
		expect(chatConfig({})).toEqual({ channelId: null });
		expect(chatConfig({ DISCORD_CHAT_CHANNEL: ` ${CHAT} ` })).toEqual({
			channelId: CHAT,
		});
		expect("problem" in chatConfig({ DISCORD_CHAT_CHANNEL: "#irc-chat" })).toBe(
			true
		);
	});
});

describe("global chat to Discord", () => {
	test("lines that came together are one quiet message without pings", async () => {
		const { bridge, discord, sent } = setup([
			{ cursor: "c1", lines: [] },
			{ cursor: "c2", lines: [line("a"), line("b")] },
		]);
		expect(await bridge.pass()).toBe(true);
		expect(discord.calls).toEqual([]);
		await bridge.pass();
		expect(sent.map((s) => s.body)).toEqual([{}, { cursor: "c1" }]);
		expect(discord.posts()).toHaveLength(1);
		expect(discord.calls[0]).toEqual({
			body: {
				allowed_mentions: { parse: [] },
				content: "line a\nline b",
				enforce_nonce: true,
				flags: 4100,
				nonce: "a",
			},
			method: "POST",
			path: `/channels/${CHAT}/messages`,
		});
	});

	test("a line handed over twice is posted once", async () => {
		const { bridge, discord } = setup([
			{ cursor: "c1", lines: [line("a")] },
			{ cursor: "c2", lines: [line("a"), line("b")] },
		]);
		await bridge.pass();
		await bridge.pass();
		expect(discord.posts().map(contentOf)).toEqual(["line a", "line b"]);
	});

	test("messages stay within Discord's length", () => {
		const long = "x".repeat(1200);
		expect(messagesOf([line("a", long), line("b", long), line("c")])).toEqual([
			line("a", long),
			line("b", `${long}\nline c`),
		]);
	});

	test("an outage is one log line and keeps the place", async () => {
		const { bridge, lines, sent } = setup([
			{ cursor: "c1", lines: [] },
			new Error("down"),
			new Error("down"),
			{ cursor: "c2", lines: [] },
		]);
		await bridge.pass();
		expect(await bridge.pass()).toBe(false);
		expect(await bridge.pass()).toBe(false);
		expect(await bridge.pass()).toBe(true);
		expect(sent.at(-1)?.body).toEqual({ cursor: "c1" });
		expect(lines).toEqual([
			"presence: warning: global chat: reading global chat: down",
			"presence: global chat: reading global chat: works again",
		]);
	});

	test("Discord not answering: tried again with the same nonce; a refusal is not", async () => {
		const answers = [0, 503, 200, 403];
		const discord = fakeDiscord(() => ({ status: answers.shift() ?? 200 }));
		const { bridge, lines } = setup(
			[
				{ cursor: "c1", lines: [line("a")] },
				{ cursor: "c2", lines: [line("b")] },
			],
			discord
		);
		await bridge.pass();
		expect(discord.posts().map(contentOf)).toEqual([
			"line a",
			"line a",
			"line a",
		]);
		await bridge.pass();
		expect(discord.posts()).toHaveLength(4);
		expect(lines).toEqual([
			"presence: warning: global chat: posting in Discord: Discord answered 403",
		]);
	});
});

describe("Discord to global chat", () => {
	test("a person's message is handed in under the name the server shows", async () => {
		const { bridge, lines, sent } = setup();
		bridge.onEvent("MESSAGE_CREATE", written());
		bridge.onEvent(
			"MESSAGE_CREATE",
			written({ content: SECRET_TEXT, member: { nick: "Kiwi [SG]" }, type: 19 })
		);
		await bridge.settled();
		expect(sent).toEqual([
			{
				body: {
					discordId: USER,
					messageId: MESSAGE,
					name: "Kiwi",
					text: "hello there",
					username: "kiwi_1",
				},
				path: "/chat/post",
			},
			{
				body: {
					discordId: USER,
					messageId: MESSAGE,
					name: "Kiwi [SG]",
					text: SECRET_TEXT,
					username: "kiwi_1",
				},
				path: "/chat/post",
			},
		]);
		expect(lines).toEqual([]);
	});

	test("bots, webhooks, system messages and other channels are left alone", async () => {
		const { bridge, sent } = setup();
		for (const extra of [
			{ author: { bot: true, id: BOT, username: "titan.tf" } },
			{ webhook_id: MOD },
			{ author: { id: USER, system: true, username: "Discord" } },
			{ type: 7 },
			{ channel_id: MOD },
			{ content: "" },
		]) {
			bridge.onEvent("MESSAGE_CREATE", written(extra));
		}
		bridge.onEvent("MESSAGE_UPDATE", written());
		await bridge.settled();
		expect(sent).toEqual([]);
	});

	test("names instead of ids, words instead of files", () => {
		expect(
			plainMessage({
				attachments: [{ content_type: "image/png" }, { filename: "a.dem" }],
				content: `hi <@${MOD}> <@!${USER}>\n<@&${MOD}> in <#${CHAT}> <a:pog:${BOT}> <t:1766253600:R>`,
				mentions: [{ global_name: "Mod", id: MOD, username: "mod" }],
			})
		).toBe("hi @Mod @member @role in #channel :pog: [image] [file]");
	});

	test("deleted messages leave global chat", async () => {
		const { bridge, sent } = setup();
		bridge.onEvent("MESSAGE_DELETE", { channel_id: CHAT, id: MESSAGE });
		bridge.onEvent("MESSAGE_DELETE", { channel_id: MOD, id: MESSAGE });
		bridge.onEvent("MESSAGE_DELETE_BULK", {
			channel_id: CHAT,
			ids: [MESSAGE, USER],
		});
		await bridge.settled();
		expect(sent).toEqual([
			{ body: { messageIds: [MESSAGE] }, path: "/chat/delete" },
			{ body: { messageIds: [MESSAGE, USER] }, path: "/chat/delete" },
		]);
	});

	test("asks for message texts and says so when Discord refuses them", () => {
		const { bridge, lines } = setup();
		expect(bridge.intents).toEqual([
			Intent.GuildMessages,
			Intent.MessageContent,
		]);
		bridge.onIntentsRefused([Intent.MessageContent]);
		expect(lines).toHaveLength(1);
		expect(lines[0]).toContain("Message Content");
	});
});
