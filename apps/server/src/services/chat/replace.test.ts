// Chat replacements (#177): others read the staff words, the stored line stays
// as typed, a mention keeps its name, and the game gets the same rules.
//
// Run: bun test src/services/chat/replace.test.ts
import {
	beforeAll,
	beforeEach,
	describe,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";
import {
	CHAT_REPLACE_LIMITS,
	CHAT_REPLACE_MODES,
	type ChatReplaceInput,
} from "@hype/contracts/chat-replace";
import { ChatMessageModel, ChatReplaceRuleModel, mongoose } from "@hype/db";
import { CHAT_REPLACE_SECTION, ChatReplaceSection } from "@hype/game-contract";

import { clearGameDb, setupGameTests } from "../game/testing/setup";
import { lastMessages } from "./previews";
import {
	activeChatReplaceRules,
	clearChatReplaceCache,
	createChatReplaceRule,
	listChatReplaceRules,
	removeChatReplaceRule,
	replacedRows,
	replacedText,
	updateChatReplaceRule,
} from "./replace";

setDefaultTimeout(30_000);

const actor = { id: new mongoose.Types.ObjectId(), name: "Staff" };
const rule = (more: Partial<ChatReplaceInput> = {}): ChatReplaceInput => ({
	enabled: true,
	mode: "word",
	pattern: "ez",
	replacement: "good game",
	...more,
});
const add = (more: Partial<ChatReplaceInput> = {}) =>
	createChatReplaceRule(actor, rule(more));

beforeAll(async () => {
	await setupGameTests(["ChatReplaceRule", "ChatMessage", "ServerLog"]);
}, 120_000);

beforeEach(async () => {
	await clearGameDb();
	clearChatReplaceCache();
});

describe("shown lines", () => {
	test("are swapped while the stored line stays as typed", async () => {
		await ChatMessageModel.create({
			channel: "global",
			message: "EZ win",
			steamId: "76561198000000001",
		});
		await add();
		const { last } = await lastMessages(["global"], null);
		expect(last.get("global")?.message).toBe("good game win");
		expect((await ChatMessageModel.findOne({}).lean())?.message).toBe("EZ win");
	});

	test("keep a mentioned name and move its place", async () => {
		await add();
		const mention = { length: 3, start: 3, steamId: "76561198000000002" };
		const [line] = await replacedRows([
			{ mentions: [mention], message: "ez @ez" },
		]);
		expect(line).toEqual({
			mentions: [{ ...mention, start: 10 }],
			message: "good game @ez",
		});
	});

	test("follow a change at once, and a rule that is off does nothing", async () => {
		const { id } = await add();
		expect(await replacedText("ez")).toBe("good game");
		await updateChatReplaceRule(actor, id, rule({ enabled: false }));
		expect(await replacedText("ez")).toBe("ez");
		await updateChatReplaceRule(actor, id, rule({ replacement: "gg" }));
		expect(await replacedText("ez")).toBe("gg");
		await removeChatReplaceRule(actor, id);
		expect(await replacedText("ez")).toBe("ez");
	});
});

describe("the list", () => {
	test("has each text once per mode, capitals ignored", async () => {
		await add();
		await expect(add({ pattern: "EZ" })).rejects.toThrow("already a rule");
		const other = await add({ mode: "exact", pattern: "EZ" });
		await expect(
			updateChatReplaceRule(actor, other.id, rule({ pattern: "Ez" }))
		).rejects.toThrow("already a rule");
		expect((await listChatReplaceRules()).map((r) => r.mode)).toEqual([
			"word",
			"exact",
		]);
	});

	test("takes no more rules than a server reads", async () => {
		await ChatReplaceRuleModel.insertMany(
			Array.from({ length: CHAT_REPLACE_LIMITS.rules }, (_, i) =>
				rule({ pattern: `word${i}` })
			)
		);
		await expect(add()).rejects.toThrow("at most");
	});
});

describe("the game's section", () => {
	test("has the limits and modes of the website", () => {
		const { modes, ...limits } = CHAT_REPLACE_SECTION;
		expect([...modes]).toEqual([...CHAT_REPLACE_MODES]);
		expect(limits).toEqual({ ...CHAT_REPLACE_LIMITS });
	});

	test("gets a new `rev` with every change", async () => {
		const none = await activeChatReplaceRules();
		expect(ChatReplaceSection.parse(none).rules).toEqual([]);
		const { id } = await add();
		const one = ChatReplaceSection.parse(await activeChatReplaceRules());
		expect(one.rules).toEqual([
			{ mode: "word", pattern: "ez", replacement: "good game" },
		]);
		expect(one.rev).not.toBe(none.rev);
		await removeChatReplaceRule(actor, id);
		expect((await activeChatReplaceRules()).rev).toBe(none.rev);
	});
});
