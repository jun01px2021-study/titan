/// <reference types="bun" />

import { describe, expect, test } from "bun:test";

import { ApiError, RequestTimeoutError } from "@hype/contracts/http-client";
import { MAP_PART_BYTES } from "@hype/contracts/staff-map-adds";

import {
	mergeFiles,
	PART_TRIES,
	partsThere,
	resumeProblem,
	retryDelay,
	sendParts,
	type UploadPart,
	unsentFiles,
	uploadParts,
	uploadProgress,
	waitFor,
} from "./upload-plan";

const MAP = { name: "cp_example.bsp", size: 2 * MAP_PART_BYTES + 10 };
const NAV = { name: "cp_example.nav", size: 100 };
const noWait = () => Promise.resolve();
const offline = () => new TypeError("Failed to fetch");
const refused = () => new ApiError(422, "BAD_PART", "Not a part of this file");
const keys = (parts: readonly UploadPart[]) => parts.map((part) => part.key);

describe("uploadParts", () => {
	test("cuts every file, and only the last part of a file is smaller", () => {
		const parts = uploadParts([MAP, NAV]);
		expect(keys(parts)).toEqual([
			"0/cp_example.bsp",
			"1/cp_example.bsp",
			"2/cp_example.bsp",
			"0/cp_example.nav",
		]);
		expect(parts.map((part) => part.size)).toEqual([
			MAP_PART_BYTES,
			MAP_PART_BYTES,
			10,
			100,
		]);
		expect(parts[2]).toMatchObject({
			end: MAP.size,
			start: 2 * MAP_PART_BYTES,
		});
	});

	test("a file of exactly one part has no empty second one", () => {
		const whole = { name: "cp_example.bsp", size: MAP_PART_BYTES };
		expect(uploadParts([whole])).toHaveLength(1);
	});
});

describe("uploadProgress", () => {
	const parts = uploadParts([MAP, NAV]);

	test("counts bytes, not parts", () => {
		const sent = new Map([
			["0/cp_example.bsp", 1],
			["1/cp_example.bsp", 0.5],
		]);
		expect(uploadProgress(parts, sent)).toEqual({
			percent: 74,
			sent: 1.5 * MAP_PART_BYTES,
			total: MAP.size + NAV.size,
		});
	});

	test("says 100 only when everything went out", () => {
		const almost = new Map(keys(parts).map((key) => [key, 1]));
		almost.set("0/cp_example.nav", 0.5);
		expect(uploadProgress(parts, almost).percent).toBe(99);
		almost.set("0/cp_example.nav", 1);
		expect(uploadProgress(parts, almost).percent).toBe(100);
		expect(uploadProgress([], new Map()).percent).toBe(0);
	});
});

describe("retryDelay", () => {
	test("waits longer after every failure of the connection", () => {
		expect([1, 2, 3, 4].map((n) => retryDelay(offline(), n))).toEqual([
			1000, 2000, 4000, 8000,
		]);
		expect(retryDelay(new RequestTimeoutError(1), 1)).toBe(1000);
		expect(retryDelay(offline(), PART_TRIES)).toBeNull();
		// A longer upload may ask for more patience.
		expect(retryDelay(offline(), PART_TRIES, 12)).toBe(15_000);
		expect(retryDelay(offline(), 12, 12)).toBeNull();
	});

	test("keeps to Retry-After", () => {
		const busy = new ApiError(
			429,
			"RATE_LIMITED",
			"Slow down",
			undefined,
			undefined,
			30_000
		);
		expect(retryDelay(busy, 1)).toBe(30_000);
	});

	test("does not send again what the API refused", () => {
		expect(retryDelay(refused(), 1)).toBeNull();
		expect(retryDelay(new ApiError(502, "HTTP_502", "Bad"), 1)).toBe(1000);
	});
});

describe("sendParts", () => {
	const parts = uploadParts([MAP, NAV]);
	const { signal } = new AbortController();

	test("sends every part once, a few at a time", async () => {
		let open = 0;
		let most = 0;
		const done: string[] = [];
		await sendParts({
			atOnce: 2,
			onDone: (part) => done.push(part.key),
			parts,
			send: async () => {
				open += 1;
				most = Math.max(most, open);
				await Promise.resolve();
				open -= 1;
			},
			signal,
		});
		expect(most).toBe(2);
		expect(done.sort()).toEqual(keys(parts).sort());
	});

	test("sends a failed part again and goes on", async () => {
		const sent: string[] = [];
		const again: string[] = [];
		const waits: number[] = [];
		await sendParts({
			atOnce: 1,
			onDone: () => undefined,
			onRetry: (part) => again.push(part.key),
			parts,
			send: ({ key }) => {
				sent.push(key);
				return sent.length === 2 || sent.length === 3
					? Promise.reject(offline())
					: Promise.resolve();
			},
			signal,
			wait: (ms) => {
				waits.push(ms);
				return Promise.resolve();
			},
		});
		expect(again).toEqual(["1/cp_example.bsp", "1/cp_example.bsp"]);
		expect(waits).toEqual([1000, 2000]);
		expect(sent).toHaveLength(parts.length + 2);
	});

	test("stops at a refused part and tells why; a second start sends the rest", async () => {
		const done = new Set<string>();
		const first = sendParts({
			atOnce: 1,
			onDone: (part) => done.add(part.key),
			parts,
			send: ({ part }) =>
				part === 1 ? Promise.reject(refused()) : Promise.resolve(),
			signal,
			wait: noWait,
		});
		await expect(first).rejects.toThrow("Not a part of this file");
		expect([...done]).toEqual(["0/cp_example.bsp"]);

		const sent: string[] = [];
		await sendParts({
			atOnce: 1,
			onDone: () => undefined,
			parts: parts.filter((part) => !done.has(part.key)),
			send: ({ key }) => {
				sent.push(key);
				return Promise.resolve();
			},
			signal,
		});
		expect(sent).toEqual(keys(parts).slice(1));
	});

	test("gives up on a part after its last try", async () => {
		let tries = 0;
		const sending = sendParts({
			atOnce: 1,
			onDone: () => undefined,
			parts,
			send: () => {
				tries += 1;
				return Promise.reject(offline());
			},
			signal,
			wait: noWait,
		});
		await expect(sending).rejects.toThrow("Failed to fetch");
		expect(tries).toBe(PART_TRIES);
	});

	test("cancel stops it, also while it waits", async () => {
		const cancel = new AbortController();
		let tries = 0;
		const sending = sendParts({
			onDone: () => undefined,
			parts,
			send: () => {
				tries += 1;
				return Promise.reject(offline());
			},
			signal: cancel.signal,
			wait: (ms, stopped) => {
				queueMicrotask(() => cancel.abort(new Error("Cancelled")));
				return waitFor(ms, stopped);
			},
		});
		await expect(sending).rejects.toThrow("Cancelled");
		expect(tries).toBeLessThanOrEqual(3);
	});
});

describe("going on after a reload", () => {
	const upload = (map: number[], nav: number[]) => ({
		mine: true,
		parts: [
			{ file: MAP.name, got: map },
			{ file: NAV.name, got: nav },
		],
	});

	test("knows the files that are not completely there", () => {
		expect(unsentFiles([MAP, NAV], upload([], []))).toEqual([MAP, NAV]);
		expect(unsentFiles([MAP, NAV], upload([0, 2], [0]))).toEqual([MAP]);
		expect(unsentFiles([MAP, NAV], upload([0, 1, 2], [0]))).toEqual([]);
	});

	test("sends only the parts that are missing", () => {
		const there = partsThere(upload([0, 2], [0]));
		const left = uploadParts([MAP, NAV]).filter(({ key }) => !there.has(key));
		expect(keys(left)).toEqual(["1/cp_example.bsp"]);
	});

	test("takes only the files it began with", () => {
		const other = { ...MAP, size: MAP.size + 1 };
		expect(resumeProblem([MAP], [{ ...MAP, name: "CP_Example.bsp" }])).toBe("");
		expect(resumeProblem([], [])).toBe("");
		expect(resumeProblem([MAP, NAV], [MAP])).toContain(NAV.name);
		expect(resumeProblem([MAP], [other])).toContain("another size");
	});
});

describe("mergeFiles", () => {
	test("a file dropped again replaces the old one", () => {
		const old = [{ name: "CP_Example.bsp", size: 1 }, NAV];
		const merged = mergeFiles(old, [{ name: "cp_example.bsp ", size: 2 }]);
		expect(merged).toEqual([{ name: "cp_example.bsp ", size: 2 }, NAV]);
	});
});
