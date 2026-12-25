/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import { cityOf } from "./data-centres";
import {
	downloadLine,
	downloadNow,
	leftText,
	percentOf,
	speedText,
	totals,
} from "./network-speed";
import type { PackView, ProgressEvent } from "./types";

const MB = 1024 * 1024;

const pack = (key: string, status: PackView["status"], totalSize: number) =>
	({ key, remote: { totalSize }, status }) as PackView;
const event = (key: string, over: Partial<ProgressEvent>): ProgressEvent => ({
	bytesDone: 0,
	bytesPerSec: 0,
	bytesTotal: 0,
	filesDone: 0,
	filesTotal: 0,
	key,
	message: null,
	phase: "downloading",
	...over,
});

const core = pack("core", "outdated", 500 * MB);
const maps = pack("maps", "not_installed", 300 * MB);
const running = event("core", {
	bytesDone: 40 * MB,
	bytesPerSec: 2 * MB,
	bytesTotal: 100 * MB,
});

describe("what downloads now", () => {
	test("nothing, also while packs are only checked or put in place", () => {
		expect(downloadNow([], {})).toBeNull();
		expect(downloadNow([maps], {})).toBeNull();
		expect(
			downloadNow([core], {
				core: event("core", { bytesTotal: 5, phase: "verifying" }),
			})
		).toBeNull();
	});

	test("counts the running pack and the ones that wait", () => {
		expect(downloadNow([core, maps], { core: running })).toEqual({
			bytesPerSec: 2 * MB,
			done: 40 * MB,
			left: 360 * MB,
			total: 400 * MB,
		});
	});

	test("stays between two packs, while the next one waits", () => {
		const checking = { core: event("core", { phase: "installing" }) };
		expect(downloadNow([core, maps], checking)).toBeNull();
		expect(downloadNow([core, maps], checking, true)).toEqual({
			bytesPerSec: 0,
			done: 0,
			left: 300 * MB,
			total: 300 * MB,
		});
	});

	test("leaves out a pack whose files are only checked meanwhile", () => {
		const checked = event("maps", {
			bytesDone: 200 * MB,
			bytesTotal: 300 * MB,
			phase: "verifying",
		});
		expect(downloadNow([core, maps], { core: running, maps: checked })).toEqual(
			downloadNow([core], { core: running })
		);
	});

	test("adds up the speed of packs that run together", () => {
		const both = {
			core: running,
			maps: event("maps", { bytesPerSec: 3 * MB, bytesTotal: 300 * MB }),
		};
		expect(downloadNow([core, maps], both)?.bytesPerSec).toBe(5 * MB);
	});

	test("counts a mod from GameBanana, which is no Titan pack", () => {
		const mod = event("gamebanana-1", {
			bytesDone: MB,
			bytesPerSec: MB,
			bytesTotal: 5 * MB,
		});
		expect(downloadNow([], { "gamebanana-1": mod })).toEqual({
			bytesPerSec: MB,
			done: MB,
			left: 4 * MB,
			total: 5 * MB,
		});
	});

	test("an update that waits has no known size, so there is no time left", () => {
		const update = pack("maps", "outdated", 300 * MB);
		const now = downloadNow([core, update], { core: running });
		expect(now?.left).toBeNull();
		expect(now && leftText(now)).toBeNull();
	});

	test("a pack that is put in place keeps its bytes in the total", () => {
		const installing = { maps: event("maps", { phase: "installing" }) };
		expect(totals([maps], installing)).toEqual({
			done: 300 * MB,
			left: 0,
			total: 300 * MB,
		});
	});
});

describe("the words", () => {
	test("speed", () => {
		expect(speedText(24 * MB)).toBe("24 MB a second");
		expect(speedText(1.26 * MB)).toBe("1.3 MB a second");
		expect(speedText(9.97 * MB)).toBe("10 MB a second");
		expect(speedText(300 * 1024)).toBe("300 KB a second");
	});

	test("time left, only with a speed and a size", () => {
		expect(leftText({ bytesPerSec: 2 * MB, left: 360 * MB }, 0)).toBe(
			"3 min left"
		);
		expect(leftText({ bytesPerSec: MB, left: 7200 * MB }, 0)).toBe("2 h left");
		expect(leftText({ bytesPerSec: 0, left: MB }, 0)).toBeNull();
		expect(leftText({ bytesPerSec: MB, left: null }, 0)).toBeNull();
		expect(leftText({ bytesPerSec: MB, left: 0 }, 0)).toBeNull();
	});

	test("percent", () => {
		expect(percentOf({ done: 999, total: 1000 })).toBe(99);
		expect(percentOf({ done: 5, total: 5 })).toBe(100);
		expect(percentOf({ done: 0, total: 0 })).toBeNull();
	});

	test("the sidebar's line shows no speed while TF2 runs", () => {
		const now = {
			bytesPerSec: 24 * MB,
			done: 40 * MB,
			left: null,
			total: 100 * MB,
		};
		expect(downloadLine(now, false)).toBe("24 MB a second");
		expect(downloadLine(now, true)).toBe("40 MB of 100 MB");
		expect(downloadLine({ ...now, done: 0, total: 0 }, false)).toBe(
			"Starting…"
		);
		expect(downloadLine({ ...now, bytesPerSec: 0 }, false)).toBe(
			"40 MB of 100 MB"
		);
	});

	test("the data centre's city, or its code when it isn't known", () => {
		expect(cityOf("SIN")).toBe("Singapore");
		expect(cityOf("XYZ")).toBe("XYZ");
	});
});
