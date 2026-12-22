/// <reference types="bun" />

import { describe, expect, test } from "bun:test";

import { currentConfirm, subscribeConfirm } from "@/lib/two-step-confirm";

import {
	createDownloads,
	DOUBLE_CLICK_MS,
	type DownloadState,
} from "./file-downloads";
import { IN_PAGE_MAX_BYTES } from "./file-progress";

const FILE = { href: "/kit/a.zip" };

/** A download manager over fakes, with what it did. */
function setup(answer: (signal: AbortSignal) => Promise<Response>) {
	const done = {
		fetched: 0,
		guards: [] as boolean[],
		handed: [] as string[],
		saved: [] as string[],
		seen: [] as (DownloadState | null)[],
	};
	const timers = new Set<() => void>();
	const clock = { now: 0 };
	const downloads = createDownloads({
		fetch: (_href, init) => {
			done.fetched += 1;
			return answer(init.signal as AbortSignal);
		},
		guard: (running) => done.guards.push(running),
		handOver: (href) => done.handed.push(href),
		later: (run) => {
			timers.add(run);
			return () => timers.delete(run);
		},
		now: () => clock.now,
		save: (blob, name) => done.saved.push(`${name}:${blob.size}`),
	});
	downloads.subscribe(() => done.seen.push(downloads.get(FILE.href)));
	const runTimers = () => {
		for (const run of [...timers]) {
			timers.delete(run);
			run();
		}
	};
	return { clock, done, downloads, runTimers };
}

const zip = (size: number) =>
	new Response(new Uint8Array(size), {
		headers: { "Content-Length": String(size) },
	});

/** Never answers; only a cancel ends it. */
const hang = (signal: AbortSignal) =>
	new Promise<Response>((_resolve, reject) => {
		signal.addEventListener("abort", () => reject(signal.reason));
	});

describe("a file read in the page", () => {
	test("waits, reads, saves, then clears its note", async () => {
		const { done, downloads, runTimers } = setup(() =>
			Promise.resolve(zip(2048))
		);
		await downloads.start(FILE);
		expect(done.saved).toEqual(["a.zip:2048"]);
		expect(done.seen[0]).toEqual({ name: "a.zip", phase: "waiting" });
		expect(done.seen).toContainEqual({
			name: "a.zip",
			phase: "reading",
			progress: { loaded: 2048, total: 2048 },
		});
		expect(downloads.get(FILE.href)).toEqual({
			bytes: 2048,
			name: "a.zip",
			phase: "done",
		});
		// The tab asks before closing only while a file is coming in.
		expect(done.guards).toEqual([true, false]);
		runTimers();
		expect(downloads.get(FILE.href)).toBeNull();
	});

	test("a second click while it runs starts nothing", async () => {
		const { done, downloads } = setup(hang);
		const first = downloads.start(FILE);
		await downloads.start(FILE);
		expect(done.fetched).toBe(1);
		downloads.cancel(FILE.href);
		await first;
	});

	test("cancel saves nothing, and the next try works", async () => {
		let answer = hang;
		const { done, downloads } = setup((signal) => answer(signal));
		const first = downloads.start(FILE);
		downloads.cancel(FILE.href);
		await first;
		expect(downloads.get(FILE.href)?.phase).toBe("cancelled");
		expect(done.saved).toEqual([]);
		answer = () => Promise.resolve(zip(10));
		await downloads.start(FILE);
		expect(done.saved).toEqual(["a.zip:10"]);
	});

	test("a failure stays, says why, and can be tried again", async () => {
		let status = 404;
		const { done, downloads, runTimers } = setup(() =>
			Promise.resolve(status === 200 ? zip(10) : new Response("no", { status }))
		);
		await downloads.start(FILE);
		runTimers();
		expect(downloads.get(FILE.href)).toEqual({
			message: "This file is no longer here.",
			name: "a.zip",
			phase: "failed",
		});
		expect(done.saved).toEqual([]);
		status = 200;
		await downloads.start(FILE);
		expect(downloads.get(FILE.href)?.phase).toBe("done");
	});

	test("too large for the page: the browser gets it, with no bar", async () => {
		const huge = new Response(new Uint8Array(1), {
			headers: { "Content-Length": String(IN_PAGE_MAX_BYTES + 1) },
		});
		const { done, downloads } = setup(() => Promise.resolve(huge));
		await downloads.start(FILE);
		expect(done.handed).toEqual([FILE.href]);
		expect(done.saved).toEqual([]);
		expect(done.seen.some((state) => state?.phase === "reading")).toBe(false);
		expect(downloads.get(FILE.href)?.phase).toBe("browser");
	});

	test("a refused file is asked for again once the person confirmed", async () => {
		let sent = 0;
		const refusal = () =>
			Response.json(
				{
					error: {
						code: "TWO_STEP_REQUIRED",
						details: { action: null, methods: ["app"], reason: "critical" },
						message: "Confirm it's you",
					},
				},
				{ status: 403 }
			);
		const { done, downloads } = setup(() => {
			sent += 1;
			return Promise.resolve(sent === 1 ? refusal() : zip(10));
		});
		const stop = subscribeConfirm(() => currentConfirm()?.settle(true));
		await downloads.start(FILE);
		stop();
		expect(sent).toBe(2);
		expect(done.saved).toEqual(["a.zip:10"]);
	});

	test("a file built on request takes the server's name and its own words", async () => {
		const { done, downloads } = setup(hang);
		const answer = new Response(new Uint8Array(3), {
			headers: { "Content-Disposition": 'attachment; filename="my-hud.zip"' },
		});
		const built = {
			explain: () => "The HUD could not be built.",
			href: "/api/hud/compile",
			label: "hud.zip",
			open: () => Promise.resolve(answer),
		};
		await downloads.start(built);
		expect(done.saved).toEqual(["my-hud.zip:3"]);
		await downloads.start({
			...built,
			open: () => Promise.resolve(new Response("", { status: 500 })),
		});
		expect(downloads.get(built.href)).toEqual({
			message: "The HUD could not be built.",
			name: "hud.zip",
			phase: "failed",
		});
		expect(done.fetched).toBe(0);
	});
});

describe("a file the browser downloads", () => {
	test("the second half of a double click is ignored", () => {
		const { clock, downloads } = setup(hang);
		expect(downloads.handToBrowser(FILE)).toBe(true);
		expect(downloads.get(FILE.href)).toEqual({
			name: "a.zip",
			phase: "browser",
		});
		clock.now = 300;
		expect(downloads.handToBrowser(FILE)).toBe(false);
		clock.now = DOUBLE_CLICK_MS + 1;
		expect(downloads.handToBrowser(FILE)).toBe(true);
	});
});
