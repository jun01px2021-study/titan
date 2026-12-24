// POST /server/console (titantf/titan#1748): lines are cleaned before they are
// stored, a batch counts once, and what is kept has a limit.
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";
import {
	CONSOLE_KEEP_LINES,
	type ConsoleFeedPart,
} from "@hype/contracts/server-console";
import { ServerConsoleBatchModel, ServerConsoleModel } from "@hype/db";
import {
	CONSOLE_BATCH_LINES,
	type ServerConsoleResponse,
} from "@hype/game-contract";

import type { App } from "../../../app";
import {
	resetServerAdmin,
	setupServerAdmin,
} from "../../../services/game/server-admin/testing";
import {
	createSimServer,
	type SimServer,
} from "../../../services/game/testing/sim";

let app: App;
let sim: SimServer;

beforeAll(async () => {
	app = await setupServerAdmin();
	await Promise.all([
		ServerConsoleBatchModel.init(),
		ServerConsoleModel.init(),
	]);
}, 120_000);

beforeEach(async () => {
	await resetServerAdmin();
	sim = await createSimServer(app);
});

const batch = (printed: string[], extra: Record<string, unknown> = {}) => ({
	batchId: crypto.randomUUID(),
	lines: printed.map((s) => ({ s, t: Date.now() })),
	...extra,
});
const post = (body: unknown) => sim.request("POST", "/server/console", body);

async function read(after: number | null = null): Promise<ConsoleFeedPart> {
	const { readConsoleFeed } = await import(
		"../../../services/servers/console/store"
	);
	const [part] = await readConsoleFeed([sim.serverId], [after]);
	if (!part) {
		throw new Error("no feed");
	}
	return part;
}
const texts = (part: ConsoleFeedPart) => part.lines.map((line) => line.text);

describe("storing", () => {
	test("nothing secret reaches the database", async () => {
		const res = await post(
			batch([
				'rcon_password "hunter2"',
				'"Name<2><[U:1:3]><>" connected, address "192.0.2.44:27005"',
				"https://discord.com/api/webhooks/123/abcDEF_-456",
			])
		);
		expect(res.status).toBe(200);
		const stored = JSON.stringify(await ServerConsoleBatchModel.find().lean());
		expect(stored).not.toContain("hunter2");
		// The whole address: "2.44" alone is also in a time such as 22:22:42.448.
		expect(stored).not.toContain("192.0.2.44");
		expect(stored).not.toContain("abcDEF");
		expect(stored).toContain("192.0.x.x");
	});

	test("numbers the lines, skips blank ones, and a batch counts once", async () => {
		const body = batch(["one", "", "two"]);
		expect((await post(body)).status).toBe(200);
		expect((await post(body)).status).toBe(200);
		expect((await post(batch(["three"]))).status).toBe(200);
		const part = await read();
		expect(texts(part)).toEqual(["one", "two", "three"]);
		expect(part.lines.map((line) => line.seq)).toEqual([1, 2, 3]);
		expect(part.cursor).toBe(3);
		expect(texts(await read(2))).toEqual(["three"]);
		expect(texts(await read(3))).toEqual([]);
	});

	test("says how many lines the feed left out", async () => {
		await post(batch(["one"], { dropped: 41 }));
		expect(texts(await read()).at(-1)).toContain("41");
	});

	test("a server sends to its own console only", async () => {
		await post(batch(["mine"]));
		sim = await createSimServer(app);
		expect(texts(await read())).toEqual([]);
	});

	test("deletes lines over the limit", async () => {
		await post(batch(["old"]));
		await ServerConsoleModel.updateOne(
			{ serverId: sim.serverId },
			{ $set: { lineSeq: CONSOLE_KEEP_LINES + 499 } }
		);
		await post(batch(["new", "newer"]));
		const kept = await ServerConsoleBatchModel.find().lean();
		expect(kept.map((row) => row.lines[0]?.x)).toEqual(["new"]);
	});

	test("too many lines, too long lines and a wrong token are refused", async () => {
		const many = Array.from({ length: CONSOLE_BATCH_LINES + 1 }, () => "x");
		expect((await post(batch(many))).status).toBe(400);
		expect((await post(batch(["x".repeat(1001)]))).status).toBe(400);
		const res = await app.request("/api/game/v1/server/console", {
			body: JSON.stringify(batch(["x"])),
			headers: {
				authorization: "Bearer nope",
				"content-type": "application/json",
			},
			method: "POST",
		});
		expect(res.status).toBe(401);
	});
});

describe("reading", () => {
	test("the feed sends more often while staff watch", async () => {
		const { markConsoleWatched } = await import(
			"../../../services/servers/console/store"
		);
		const nextMs = async () =>
			((await (await post(batch([]))).json()) as ServerConsoleResponse).nextMs;
		const idle = await nextMs();
		await markConsoleWatched([sim.serverId]);
		expect(await nextMs()).toBeLessThan(idle);
	});

	test("a reader waits for a batch that is still being stored", async () => {
		await post(batch(["one"]));
		// Number 2 is taken, its line is not there yet.
		await ServerConsoleModel.updateOne(
			{ serverId: sim.serverId },
			{ $inc: { lineSeq: 1 } }
		);
		await post(batch(["three"]));
		expect((await read(1)).cursor).toBe(1);
		await ServerConsoleBatchModel.updateMany(
			{},
			{ $set: { at: new Date(Date.now() - 10_000) } }
		);
		expect(texts(await read(1))).toEqual(["three"]);
	});

	test("an answer the server printed itself is recognised", async () => {
		const { addConsoleLines, wasJustPrinted } = await import(
			"../../../services/servers/console/store"
		);
		const printed = (lines: string[], now?: Date) =>
			wasJustPrinted(sim.serverId, lines, now);
		await addConsoleLines(sim.serverId, [{ text: "map: a" }]);
		expect(await printed(["map: a"])).toBe(false);
		await post(batch(["map: a", "other"]));
		await post(batch(["  players : 0"]));
		expect(await printed(["map: a", "players : 0"])).toBe(true);
		expect(await printed(["map: a", "players : 1"])).toBe(false);
		expect(await printed([])).toBe(false);
		expect(await printed(["map: a"], new Date(Date.now() + 120_000))).toBe(
			false
		);
	});

	test("history looks back with a filter", async () => {
		const { readConsoleHistory } = await import(
			"../../../services/servers/console/store"
		);
		await post(batch(["map one", '"A<2><[U:1:3]><Red>" say "map"']));
		await post(batch(["map two"]));
		const find = (before: number | null, q: string) =>
			readConsoleHistory(sim.serverId, before, { kinds: [], q });
		expect((await find(null, "MAP")).lines).toHaveLength(3);
		expect((await find(3, "map o")).lines.map((l) => l.text)).toEqual([
			"map one",
		]);
		const chat = await readConsoleHistory(sim.serverId, null, {
			kinds: ["chat"],
			q: "",
		});
		expect(chat.lines.map((line) => line.seq)).toEqual([2]);
		expect(chat.before).toBeNull();
	});
});
