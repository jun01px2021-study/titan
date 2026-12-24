/// <reference types="bun" />

// public/sw.js (#1532) with a stand-in for the browser: what a push shows,
// how one kind is grouped, what a click opens and what gets closed.

import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { runInNewContext } from "node:vm";
import type { WebPushMessage } from "@hype/contracts/push";

/** A file the page would load, or a link to a page. */
const LOADED_FILE = /(?:src|href)="[^"]+"/u;
const PUBLIC = join(import.meta.dir, "../../public");
const SOURCE = readFileSync(join(PUBLIC, "sw.js"), "utf8");
const ORIGIN = "https://titan.example";

interface Shown {
	body: string;
	close: () => void;
	data: { ids: string[] };
	icon: string;
	renotify: boolean;
	silent: boolean;
	tag: string;
	title: string;
}

type Handler = (event: Record<string, unknown>) => void;

function start({
	online = true,
	tabs = [] as string[],
	userAgent = "Windows NT 10.0",
} = {}) {
	let connected = online;
	const kept = new Map<string, Map<string, unknown>>([
		["titan-offline-0", new Map()],
		["other", new Map()],
	]);
	const handlers = new Map<string, Handler>();
	const shown = new Map<string, Shown>();
	const opened: string[] = [];
	const focused: string[] = [];
	const posts: { body: unknown; path: string }[] = [];
	const self = {
		addEventListener: (type: string, handler: Handler) =>
			handlers.set(type, handler),
		clients: {
			matchAll: () =>
				Promise.resolve(
					tabs.map((url) => ({ focus: () => focused.push(url), url }))
				),
			openWindow: (url: string) => Promise.resolve(opened.push(url)),
		},
		location: { origin: ORIGIN },
		navigator: { userAgent },
		registration: {
			getNotifications: ({ tag }: { tag?: string } = {}) =>
				Promise.resolve(
					[...shown.values()].filter((n) => tag === undefined || n.tag === tag)
				),
			showNotification: (
				title: string,
				options: Omit<Shown, "close" | "title">
			) => {
				// Plain data only, as the browser keeps it. A tag is shown once.
				const copy = JSON.parse(JSON.stringify(options)) as typeof options;
				const { tag } = copy;
				shown.set(tag, { ...copy, close: () => shown.delete(tag), title });
				return Promise.resolve();
			},
		},
	};
	runInNewContext(SOURCE, {
		caches: {
			delete: (name: string) => Promise.resolve(kept.delete(name)),
			keys: () => Promise.resolve([...kept.keys()]),
			match: (path: string, { cacheName }: { cacheName: string }) =>
				Promise.resolve(kept.get(cacheName)?.get(path)),
			open: (name: string) => {
				const files = kept.get(name) ?? new Map<string, unknown>();
				kept.set(name, files);
				return Promise.resolve({
					add: ({ path }: { path: string }) => {
						if (!connected) {
							return Promise.reject(new TypeError("Failed to fetch"));
						}
						files.set(path, `kept ${path}`);
						return Promise.resolve();
					},
				});
			},
		},
		fetch: (path: string | { mode: string }, init: { body: string }) => {
			if (typeof path !== "string") {
				return connected
					? Promise.resolve("the page")
					: Promise.reject(new TypeError("Failed to fetch"));
			}
			posts.push({ body: JSON.parse(init.body), path });
			return Promise.resolve({ ok: true });
		},
		Request: class {
			readonly path: string;
			constructor(path: string) {
				this.path = path;
			}
		},
		self,
		URL,
	});
	const fire = async (type: string, event: Record<string, unknown>) => {
		const work: unknown[] = [];
		handlers.get(type)?.({
			...event,
			waitUntil: (promise: unknown) => work.push(promise),
		});
		await Promise.all(work);
	};
	return {
		click: (notification: Shown | undefined) =>
			fire("notificationclick", { notification }),
		focused,
		kept: () => [...kept].map(([name, files]) => [name, [...files.keys()]]),
		life: (type: "activate" | "install") => fire(type, {}),
		message: (data: unknown) => fire("message", { data }),
		opened,
		/** What the worker answers; undefined when it leaves the request alone. */
		page: async (request: { method: string; mode: string }) => {
			let answer: unknown;
			await fire("fetch", {
				request,
				respondWith: (response: unknown) => {
					answer = response;
				},
			});
			return await answer;
		},
		posts,
		setOnline: (next: boolean) => {
			connected = next;
		},
		push: (message: WebPushMessage) =>
			fire("push", { data: { json: () => message } }),
		pushRaw: (data: unknown) => fire("push", { data }),
		shown: () => [...shown.values()],
	};
}

const offer = (id: string): WebPushMessage => ({
	group: "trading",
	groupLabel: "Trading",
	ids: [id],
	kind: "show",
	single: {
		body: "You received a trade offer.",
		title: "Trade offer",
		url: "/trading",
	},
});

describe("a push", () => {
	test("shows one notification with its text", async () => {
		const worker = start();
		await worker.push(offer("a"));
		const [one] = worker.shown();
		expect(one?.title).toBe("Trade offer");
		expect(one?.body).toBe("You received a trade offer.");
		expect(one?.silent).toBe(false);
	});

	test("the same kind is grouped, another kind is its own", async () => {
		const worker = start();
		await worker.push(offer("a"));
		await worker.push(offer("b"));
		await worker.push({
			group: "market",
			groupLabel: "Market",
			ids: ["c", "d", "e"],
			kind: "show",
		});
		expect(worker.shown().map(({ body, title }) => [title, body])).toEqual([
			["2 new Trading notifications", "Click to see them."],
			["3 new Market notifications", "Click to see them."],
		]);
	});

	test("a phone is tapped, not clicked", async () => {
		const worker = start({ userAgent: "Linux; Android 10; Mobile" });
		await worker.push(offer("a"));
		await worker.push(offer("b"));
		expect(worker.shown()[0]?.body).toBe("Tap to see them.");
	});

	test("one it cannot read still shows something", async () => {
		const worker = start();
		await worker.pushRaw(null);
		await worker.pushRaw({
			json: () => {
				throw new SyntaxError("not JSON");
			},
		});
		expect(worker.shown().map((n) => n.title)).toEqual([
			"1 new Titan notification",
		]);
	});
});

describe("a click", () => {
	test("opens the page and reads the notification", async () => {
		const worker = start({ tabs: [`${ORIGIN}/forum`] });
		await worker.push(offer("a"));
		await worker.click(worker.shown()[0]);
		expect(worker.opened).toEqual([`${ORIGIN}/trading`]);
		expect(worker.posts).toEqual([
			{ body: { ids: ["a"] }, path: "/api/core/notifications/read" },
		]);
		expect(worker.shown()).toEqual([]);
	});

	test("goes to the tab that already shows the page", async () => {
		const worker = start({ tabs: [`${ORIGIN}/trading`] });
		await worker.push(offer("a"));
		await worker.click(worker.shown()[0]);
		expect(worker.focused).toEqual([`${ORIGIN}/trading`]);
		expect(worker.opened).toEqual([]);
	});

	test("a group opens the unread ones and leaves them unread", async () => {
		const worker = start();
		await worker.push(offer("a"));
		await worker.push(offer("b"));
		await worker.click(worker.shown()[0]);
		expect(worker.opened).toEqual([`${ORIGIN}/notifications?unread=1`]);
		expect(worker.posts).toEqual([]);
	});

	test("never leaves the site", async () => {
		const worker = start();
		await worker.push({
			...offer("a"),
			single: { body: "b", title: "t", url: "https://evil.example/x" },
		} as WebPushMessage);
		await worker.click(worker.shown()[0]);
		expect(worker.opened).toEqual([`${ORIGIN}/notifications`]);
	});
});

describe("read somewhere else", () => {
	test("closes it, and a group keeps its other ones without a sound", async () => {
		const worker = start();
		await worker.push(offer("a"));
		await worker.push(offer("b"));
		await worker.push(offer("c"));
		await worker.push({ ids: ["a"], kind: "clear" });
		const [left] = worker.shown();
		expect(left?.title).toBe("2 new Trading notifications");
		expect(left?.silent).toBe(true);
		expect(left?.renotify).toBe(false);
		// The open page asks the same.
		await worker.message({ ids: ["b", "c"], kind: "clear" });
		expect(worker.shown()).toEqual([]);
	});
});

describe("the offline page", () => {
	const PAGE = { method: "GET", mode: "navigate" };

	test("shows only when a page can't be reached", async () => {
		const worker = start();
		await worker.life("install");
		expect(await worker.page(PAGE)).toBe("the page");
		worker.setOnline(false);
		expect(await worker.page(PAGE)).toBe("kept /offline.html");
	});

	test("API calls, files and sent forms are left alone", async () => {
		const worker = start({ online: false });
		expect(await worker.page({ method: "GET", mode: "cors" })).toBeUndefined();
		expect(
			await worker.page({ method: "GET", mode: "no-cors" })
		).toBeUndefined();
		expect(
			await worker.page({ method: "POST", mode: "navigate" })
		).toBeUndefined();
	});

	test("keeps that one file and drops its older copies", async () => {
		const worker = start();
		await worker.life("install");
		await worker.life("activate");
		await worker.page(PAGE);
		expect(worker.kept()).toEqual([
			["other", []],
			["titan-offline-1", ["/offline.html"]],
		]);
	});

	test("a file it can't keep does not stop notifications", async () => {
		const worker = start({ online: false });
		await worker.life("install");
		await expect(worker.page(PAGE)).rejects.toThrow("Failed to fetch");
		await worker.push(offer("a"));
		expect(worker.shown()).toHaveLength(1);
	});

	test("loads nothing from anywhere", () => {
		const html = readFileSync(join(PUBLIC, "offline.html"), "utf8");
		expect(html).not.toMatch(LOADED_FILE);
		expect(html).toContain("You're offline");
	});
});

test("its pictures exist", () => {
	const pictures = SOURCE.match(/\/brand\/[\w/-]+\.png/gu) ?? [];
	expect(pictures).toHaveLength(2);
	for (const picture of pictures) {
		expect(readFileSync(join(PUBLIC, picture)).length).toBeGreaterThan(0);
	}
});
