/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import { readChatListWidth, writeChatListWidth } from "./chat-list-width";

function memoryStorage(initial: Record<string, string> = {}) {
	const values = new Map(Object.entries(initial));
	return {
		getItem: (key: string) => values.get(key) ?? null,
		removeItem: (key: string) => {
			values.delete(key);
		},
		setItem: (key: string, value: string) => {
			values.set(key, value);
		},
		values,
	};
}

describe("the channel list's saved width", () => {
	test("comes back after a restart, and a reset clears it", () => {
		const storage = memoryStorage();
		writeChatListWidth(() => storage, 420);
		expect(readChatListWidth(() => storage)).toBe(420);
		writeChatListWidth(() => storage, null);
		expect(storage.values.has("chat-list-width")).toBe(false);
		expect(readChatListWidth(() => storage)).toBeNull();
	});

	test("junk is the page's own width", () => {
		const storage = memoryStorage({ "chat-list-width": "wide" });
		expect(readChatListWidth(() => storage)).toBeNull();
	});

	test("unavailable storage is no error", () => {
		const denied = () => {
			throw new Error("denied");
		};
		expect(readChatListWidth(denied)).toBeNull();
		expect(() => writeChatListWidth(denied, 420)).not.toThrow();
	});
});
