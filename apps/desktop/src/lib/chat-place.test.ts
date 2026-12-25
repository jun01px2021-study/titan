import { describe, expect, test } from "bun:test";

import { chatHashOf, chatPlaceOf } from "./chat-place";

const PLAYER = "76561198000000002";
const GROUP = "65f0a1b2c3d4e5f6a7b8c9d0";

describe("the chat an address names (#2034)", () => {
	test("a player, the guild and a group", () => {
		expect(chatPlaceOf(`messages/${PLAYER}`)).toEqual({
			kind: "player",
			steamId: PLAYER,
		});
		expect(chatPlaceOf("messages/guild")).toEqual({ kind: "guild" });
		expect(chatPlaceOf(`messages/group/${GROUP}`)).toEqual({
			id: GROUP,
			kind: "group",
		});
	});

	test("nothing else opens a chat", () => {
		for (const item of [
			null,
			"",
			"messages",
			"messages/",
			"messages/123",
			"messages/group",
			"messages/group/guild",
			"messages/guild/x",
			`messages/${PLAYER}/x`,
			`messages/group/${GROUP}/x`,
			`messages/group/${GROUP.toUpperCase()}`,
			`else/${PLAYER}`,
		]) {
			expect(chatPlaceOf(item)).toBeNull();
		}
	});
});

describe("titan.tf pages that open in Chat", () => {
	test("the messages page and every chat", () => {
		expect(chatHashOf("/messages")).toBe("chat");
		expect(chatHashOf("/messages/?from=notice")).toBe("chat");
		expect(chatHashOf("/messages/guild#last")).toBe("chat/messages/guild");
		expect(chatHashOf(`/messages/${PLAYER}?x=1`)).toBe(
			`chat/messages/${PLAYER}`
		);
		expect(chatHashOf(`/messages/group/${GROUP}`)).toBe(
			`chat/messages/group/${GROUP}`
		);
	});

	test("every other page stays a page", () => {
		for (const path of [
			"/",
			"/messages/x",
			"/messages-of-the-day",
			`/u/${PLAYER}`,
			"messages",
			"//messages",
			"/settings/privacy",
		]) {
			expect(chatHashOf(path)).toBeNull();
		}
	});
});
