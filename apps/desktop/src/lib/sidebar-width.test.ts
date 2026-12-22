/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import {
	clampSidebarWidth,
	isRailWindow,
	readSidebarWidth,
	SIDEBAR_DEFAULT,
	SIDEBAR_MAX,
	SIDEBAR_MIN,
	sidebarMaxFor,
	writeSidebarWidth,
} from "./sidebar-width";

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

describe("isRailWindow", () => {
	test("a rail of icons only under 768 px (issue #736)", () => {
		expect(isRailWindow(520)).toBe(true);
		expect(isRailWindow(767)).toBe(true);
		expect(isRailWindow(768)).toBe(false);
		// tauri.conf.json's minWidth keeps the full sidebar.
		expect(isRailWindow(900)).toBe(false);
	});
});

describe("sidebarMaxFor", () => {
	test("caps at 420 px on wide windows", () => {
		expect(sidebarMaxFor(1920)).toBe(SIDEBAR_MAX);
		expect(sidebarMaxFor(1280)).toBe(SIDEBAR_MAX);
	});

	test("never more than 40% of the window", () => {
		expect(sidebarMaxFor(900)).toBe(360);
		expect(sidebarMaxFor(1000)).toBe(400);
	});

	test("never under the minimum, even in a tiny window", () => {
		expect(sidebarMaxFor(300)).toBe(SIDEBAR_MIN);
	});
});

describe("clampSidebarWidth", () => {
	test("holds the width between the limits", () => {
		expect(clampSidebarWidth(100, 1920)).toBe(SIDEBAR_MIN);
		expect(clampSidebarWidth(900, 1920)).toBe(SIDEBAR_MAX);
		expect(clampSidebarWidth(300, 1920)).toBe(300);
	});

	test("follows the window: 420 px saved shows as 360 px at 900 px", () => {
		expect(clampSidebarWidth(420, 900)).toBe(360);
	});

	test("rounds to whole pixels and survives NaN", () => {
		expect(clampSidebarWidth(250.6, 1280)).toBe(251);
		expect(clampSidebarWidth(Number.NaN, 1280)).toBe(SIDEBAR_DEFAULT);
	});
});

describe("saved width", () => {
	test("reads the saved width, or the default", () => {
		expect(readSidebarWidth(memoryStorage({ "sidebar-width": "312" }))).toBe(
			312
		);
		expect(readSidebarWidth(memoryStorage())).toBe(SIDEBAR_DEFAULT);
		expect(readSidebarWidth(memoryStorage({ "sidebar-width": "wide" }))).toBe(
			SIDEBAR_DEFAULT
		);
	});

	test("unavailable storage falls back to the default", () => {
		const broken = {
			getItem: () => {
				throw new Error("denied");
			},
		};
		expect(readSidebarWidth(broken)).toBe(SIDEBAR_DEFAULT);
	});

	test("writes the width and clears it on the default", () => {
		const storage = memoryStorage();
		writeSidebarWidth(storage, 300);
		expect(storage.values.get("sidebar-width")).toBe("300");
		writeSidebarWidth(storage, SIDEBAR_DEFAULT);
		expect(storage.values.has("sidebar-width")).toBe(false);
	});
});
