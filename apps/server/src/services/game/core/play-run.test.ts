// Play time carried from server to server (#319), through the real game API:
// a switch keeps the supercharge, a longer break or a community server does not.
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { GamePresenceModel, GameServerModel, ProfileModel } from "@hype/db";

import type { App } from "../../../app";
import {
	clearBoostCache,
	economyXpBoost,
	superchargePct,
} from "../economy/boosts";
import { clearGameDb, setupGameTests } from "../testing/setup";
import { createSimServer, type SimServer } from "../testing/sim";
import { PLAY_RUN_BREAK_MS } from "./play-run";
import type { EventCtx } from "./registry";
import { toServerCtx } from "./trust";

const A = "76561198000004321";
const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const HOUR = 3600;
/** The test's own time between two steps. */
const SLACK = 30;
const CARRIED_RE = /"carriedSeconds":(\d+)/;

let app: App;

beforeAll(async () => {
	app = await setupGameTests();
}, 120_000);

beforeEach(async () => {
	await clearGameDb();
	clearBoostCache();
});

async function join(server: SimServer) {
	const sessionId = server.connect(A);
	await server.flush();
	return sessionId;
}

async function leave(server: SimServer) {
	server.disconnect(A);
	await server.flush();
}

const ago = (ms: number) => new Date(Date.now() - ms);

const change = (sessionId: string, set: Record<string, unknown>) =>
	GamePresenceModel.updateOne({ sessionId }, { $set: set });

async function carriedBy(sessionId: string): Promise<number> {
	const row = await GamePresenceModel.findOne({ sessionId }).lean();
	return row?.carriedSeconds ?? -1;
}

function expectAbout(seconds: number, expected: number) {
	expect(seconds).toBeGreaterThanOrEqual(expected - 1);
	expect(seconds).toBeLessThan(expected + SLACK);
}

/** The XP multiplier of a reward on `server`, in percent. */
async function boostPct(server: SimServer): Promise<number> {
	const profile = await ProfileModel.findOne({ steamId: A }).lean();
	const doc = await GameServerModel.findById(server.serverId).lean();
	const now = new Date();
	const boost = await economyXpBoost({
		baseMilliXp: 1000,
		ctx: {
			install: { firstSeenAt: now, installId: server.installId },
			occurredAt: now,
			profile: null,
			server: toServerCtx(doc as never),
			session: undefined,
			sessionId: null,
			userId: null,
		} as unknown as EventCtx,
		reason: "teamContract",
		userId: profile?.userId as never,
	});
	return Math.round(boost * 100);
}

async function shownBy(server: SimServer): Promise<number | null> {
	const { body } = await server.snapshot(A, { sections: ["profile"] });
	const found = CARRIED_RE.exec(JSON.stringify(body));
	return found ? Number(found[1]) : null;
}

describe("play time across servers", () => {
	test("a switch keeps the supercharge, and the game is told", async () => {
		const [first, second] = [
			await createSimServer(app),
			await createSimServer(app),
		];
		const one = await join(first);
		expect(await carriedBy(one)).toBe(0);
		expect(await shownBy(first)).toBeNull();
		// The game's clock counts whole seconds: exactly 2 hours could read as
		// 7199 s, one tier lower.
		await change(one, { startedAt: ago(2 * HOUR_MS + 2000) });
		await leave(first);
		const two = await join(second);
		expectAbout(await carriedBy(two), 2 * HOUR);
		expectAbout((await shownBy(second)) ?? 0, 2 * HOUR);

		const kept = await boostPct(second);
		await change(two, { carriedSeconds: 0 });
		expect(kept - (await boostPct(second))).toBe(superchargePct(2 * HOUR));
	});

	test("several switches add up, without the time between them", async () => {
		const [first, second, third] = [
			await createSimServer(app),
			await createSimServer(app),
			await createSimServer(app),
		];
		// An hour on the first, 5 minutes of loading, an hour on the second.
		const one = await join(first);
		await leave(first);
		await change(one, {
			endedAt: ago(5 * MINUTE_MS),
			startedAt: ago(65 * MINUTE_MS),
		});
		const two = await join(second);
		expectAbout(await carriedBy(two), HOUR);
		// Each switch keeps whole seconds only: two of them may lose 2 s together.
		await change(two, { startedAt: ago(HOUR_MS + 2000) });
		await leave(second);
		expectAbout(await carriedBy(await join(third)), 2 * HOUR);
	});

	test("a longer break starts over, and the game is told that too", async () => {
		const server = await createSimServer(app);
		const one = await join(server);
		await leave(server);
		await change(one, {
			carriedSeconds: 5 * HOUR,
			endedAt: ago(PLAY_RUN_BREAK_MS + MINUTE_MS),
			startedAt: ago(HOUR_MS),
		});
		const two = await join(server);
		expect(await carriedBy(two)).toBe(0);
		expect(await shownBy(server)).toBeNull();
	});

	test("a crash without a leave counts up to the last sign of the player", async () => {
		const [first, second] = [
			await createSimServer(app),
			await createSimServer(app),
		];
		const one = await join(first);
		await change(one, {
			lastSeenAt: ago(5 * MINUTE_MS),
			startedAt: ago(65 * MINUTE_MS),
		});
		expectAbout(await carriedBy(await join(second)), HOUR);
	});

	test("a leave that arrives after the join never counts twice", async () => {
		const [first, second] = [
			await createSimServer(app),
			await createSimServer(app),
		];
		const one = await join(first);
		await change(one, { startedAt: ago(HOUR_MS) });
		const two = await join(second);
		await leave(first);
		expectAbout(await carriedBy(two), HOUR);
		await change(one, { endedAt: new Date(Date.now() + HOUR_MS) });
		await leave(second);
		// The newest session before a join is the one that counts.
		expectAbout(await carriedBy(await join(first)), HOUR);
	});

	test("hours on a community server are not carried to ours", async () => {
		const community = await createSimServer(app, { trust: "community" });
		const official = await createSimServer(app);
		const one = await join(community);
		await change(one, { startedAt: ago(7 * HOUR_MS) });
		await leave(community);
		expect(await carriedBy(await join(official))).toBe(0);
	});
});
