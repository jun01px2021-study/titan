import { afterEach, beforeEach, describe, expect, test } from "bun:test";

import { saveChoice, savedChoice, savedText } from "./saved-choice";

const real = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
const put = (storage: unknown) =>
	Object.defineProperty(globalThis, "localStorage", {
		configurable: true,
		value: storage,
	});

beforeEach(() => {
	const kept = new Map<string, string>();
	put({
		getItem: (key: string) => kept.get(key) ?? null,
		removeItem: (key: string) => kept.delete(key),
		setItem: (key: string, value: string) => kept.set(key, value),
	});
});

afterEach(() => {
	if (real) {
		Object.defineProperty(globalThis, "localStorage", real);
	} else {
		Reflect.deleteProperty(globalThis, "localStorage");
	}
});

describe("a saved choice", () => {
	const TABS = ["all", "unread"] as const;

	test("is there again, until it is forgotten", () => {
		expect(savedChoice("tab", TABS)).toBeNull();
		saveChoice("tab", "all");
		expect(savedChoice("tab", TABS)).toBe("all");
		saveChoice("tab", null);
		expect(savedText("tab")).toBeNull();
	});

	test("that no longer exists is not used", () => {
		saveChoice("tab", "gone");
		expect(savedChoice("tab", TABS)).toBeNull();
	});

	test("without storage nothing breaks", () => {
		put(undefined);
		expect(() => saveChoice("tab", "all")).not.toThrow();
		expect(savedChoice("tab", TABS)).toBeNull();
	});
});
