/// <reference types="bun" />
// The choice between the bot's offer and the code (#1849).
import { afterEach, describe, expect, test } from "bun:test";

import { orderWay, readOrderWay, writeOrderWay } from "./saved-order-way";

const browser = globalThis as { window?: unknown };
const realWindow = browser.window;

/** A browser whose storage works, or throws as in a blocked private window. */
function openBrowser(blocked = false) {
	const saved = new Map<string, string>();
	const open = <T>(use: () => T): T => {
		if (blocked) {
			throw new Error("blocked");
		}
		return use();
	};
	browser.window = {
		localStorage: {
			getItem: (key: string) => open(() => saved.get(key) ?? null),
			removeItem: (key: string) => open(() => saved.delete(key)),
			setItem: (key: string, value: string) =>
				open(() => saved.set(key, value)),
		},
	};
}

afterEach(() => {
	browser.window = realWindow;
});

describe("the way of the last order", () => {
	test("is the bot, then what the player picked", () => {
		openBrowser();
		expect(readOrderWay()).toBe("bot");
		writeOrderWay("self");
		expect(readOrderWay()).toBe("self");
		writeOrderWay("bot");
		expect(readOrderWay()).toBe("bot");
	});

	test("holds for the visit where the browser keeps nothing", () => {
		openBrowser(true);
		writeOrderWay("self");
		expect(readOrderWay()).toBe("self");
		writeOrderWay("bot");
		expect(readOrderWay()).toBe("bot");
	});

	test("without the bot's offers it is the code, and the choice stays", () => {
		expect(orderWay("bot", false)).toBe("self");
		expect(orderWay("bot", true)).toBe("bot");
		expect(orderWay("self", true)).toBe("self");
	});
});
