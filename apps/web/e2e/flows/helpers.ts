// Flow helpers: a browser context per seeded account and a same-origin API
// client that sends what the web client sends (Origin + Idempotency-Key).
import { randomUUID } from "node:crypto";

import {
	type Browser,
	type BrowserContext,
	expect,
	type Locator,
	type Page,
	test,
} from "@playwright/test";

import { BASE_URL, type SessionRole, storageStateFor } from "../env";
import { monitorPage, type PageMonitor, routeDemoCdn } from "../fixtures";

export interface Session {
	api: Api;
	context: BrowserContext;
	monitor: PageMonitor;
	page: Page;
}

export interface ApiResult<T> {
	body: T;
	headers: Record<string, string>;
	status: number;
}

export interface Api {
	get: <T = Record<string, unknown>>(path: string) => Promise<ApiResult<T>>;
	send: <T = Record<string, unknown>>(
		method: "POST" | "PUT" | "PATCH" | "DELETE",
		path: string,
		body?: unknown,
		opts?: { idempotencyKey?: string }
	) => Promise<ApiResult<T>>;
}

/** What the running test of this worker opened. */
let ofTest: { contexts: BrowserContext[]; testId: string } = {
	contexts: [],
	testId: "",
};

/**
 * Closes what an earlier test left open. An open page keeps its live stream,
 * every test signs in with the same few sessions, and the server refuses the
 * seventh stream of a session: the next test's page would then only poll.
 * So a spec that opens a session in `beforeAll` opens all of them there.
 */
async function closeEarlierTests() {
	const { testId } = test.info();
	if (ofTest.testId === testId) {
		return;
	}
	const { contexts } = ofTest;
	ofTest = { contexts: [], testId };
	await Promise.all(contexts.map((context) => context.close()));
}

export async function openSession(
	browser: Browser,
	role: SessionRole,
	/** `touch`: a finger, not a mouse, so nothing hovers (use `tap`). */
	{ touch = false }: { touch?: boolean } = {}
): Promise<Session> {
	await closeEarlierTests();
	const context = await browser.newContext({
		baseURL: BASE_URL,
		hasTouch: touch,
		storageState: storageStateFor(role),
	});
	ofTest.contexts.push(context);
	const page = await context.newPage();
	await routeDemoCdn(page);
	const monitor = monitorPage(page);
	const { request } = context;
	const parse = async <T>(res: Awaited<ReturnType<typeof request.get>>) => ({
		body: (await res.json().catch(() => null)) as T,
		headers: res.headers(),
		status: res.status(),
	});
	const api: Api = {
		get: async (path) => parse(await request.get(path)),
		send: async (method, path, body, opts = {}) =>
			parse(
				await request.fetch(path, {
					data: body === undefined ? undefined : JSON.stringify(body),
					headers: {
						// Like the web client: only with a body.
						...(body === undefined
							? {}
							: { "content-type": "application/json" }),
						"idempotency-key": opts.idempotencyKey ?? randomUUID(),
						origin: BASE_URL,
					},
					method,
				})
			),
	};
	return { api, context, monitor, page };
}

export interface Me {
	balances: {
		credits: number;
		gems: number;
		luckycoins: number;
		tickets: number;
		tokens: number;
	};
	profile: { steamId: string };
	user: { id: string; name: string; role: string };
}

export async function me(api: Api): Promise<Me> {
	const res = await api.get<Me>("/api/core/me");
	if (res.status !== 200) {
		throw new Error(`/api/core/me → ${res.status}`);
	}
	return res.body;
}

/**
 * Clicks until what it opens is there: a click before the page's own code runs
 * is lost.
 */
export async function clickUntil(
	button: Locator,
	opened: Locator,
	timeout = 20_000
): Promise<void> {
	await expect(async () => {
		if (!(await opened.isVisible())) {
			await button.click({ timeout: timeout / 2 });
		}
		await expect(opened).toBeVisible({ timeout: timeout / 4 });
	}).toPass({ timeout });
}

/** Unique suffix so flows can be re-run against the same database. */
export const runId = () => Date.now().toString(36);

/**
 * Writes a post, on Home or on a guild's page, and returns its id. A player may
 * post five times a minute and other tests write as the same player, so it
 * waits for its turn. The test gets that time on top of its own.
 */
export async function writePost(
	api: Api,
	body: { content: string; guildOnly?: boolean },
	path = "/api/social/posts"
): Promise<string> {
	const TURN_MS = 70_000;
	const { timeout } = test.info();
	const began = Date.now();
	test.setTimeout(timeout + TURN_MS);
	let id = "";
	let status = 0;
	await expect(async () => {
		const made = await api.send<{ post?: { id: string } }>("POST", path, body);
		({ status } = made);
		id = made.body.post?.id ?? "";
		expect(status).not.toBe(429);
	}).toPass({ intervals: [5000], timeout: TURN_MS });
	test.setTimeout(timeout + Date.now() - began);
	expect(status).toBe(201);
	return id;
}

/** Marks every reward seen: else "You earned a reward!" covers the page. */
export async function clearRewards(api: Api): Promise<void> {
	const found = await api.get<{ items: { id: string }[] }>(
		"/api/inventory/found"
	);
	const ids = found.body.items.map(({ id }) => id);
	if (ids.length > 0) {
		await api.send("POST", "/api/inventory/found/seen", { ids });
	}
}
