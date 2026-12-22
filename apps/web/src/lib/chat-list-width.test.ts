/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import {
	chatListCookie,
	chatListWidthIn,
	parseChatListWidth,
} from "./chat-list-width";

describe("the channel list's saved width", () => {
	test("is kept for a year on every page", () => {
		expect(chatListCookie(420)).toBe(
			"titan-chat-list=420; path=/; max-age=31536000; samesite=lax"
		);
	});

	test("a reset removes the cookie", () => {
		expect(chatListCookie(null)).toBe(
			"titan-chat-list=; path=/; max-age=0; samesite=lax"
		);
	});

	test("is found among the other cookies", () => {
		expect(
			chatListWidthIn("titan-nav=1~x; titan-chat-list=420; titan-look=red")
		).toBe(420);
		expect(chatListWidthIn("old-titan-chat-list=420")).toBeNull();
		expect(chatListWidthIn("")).toBeNull();
	});

	test("a width out of the limits is held to them, junk is the default", () => {
		expect(parseChatListWidth("9999")).toBe(560);
		expect(parseChatListWidth("40")).toBe(260);
		expect(parseChatListWidth("wide")).toBeNull();
		expect(parseChatListWidth(undefined)).toBeNull();
	});
});
