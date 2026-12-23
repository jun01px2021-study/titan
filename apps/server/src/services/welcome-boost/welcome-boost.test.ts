// The welcome boost (#1716) through the real game API: who gets it, for how
// long, never twice and never both, and the launch step.
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";
import type { WelcomeBoostRules } from "@hype/contracts/welcome-boost";
import {
	MapPlayerStatModel,
	mongoose,
	NotificationModel,
	NovusWaveModel,
	ProfileModel,
	SERVERS_CONFIG_KEY,
	ServerConnectModel,
	ServerPlaytimeModel,
	ServersConfigModel,
	UserChallengeModel,
	WelcomeBoostModel,
} from "@hype/db";

import type { App } from "../../app";
import { clearBoostCache } from "../game/economy/boosts";
import { clearGameDb, setupGameTests } from "../game/testing/setup";
import { createSimServer, type SimServer } from "../game/testing/sim";
import { activeWelcomeBoost } from "./active";
import { DAY_MS, untilText, welcomeBoostKind } from "./give";
import { launchWelcomeBoost } from "./launch";

const A = "76561198000004321";
const B = "76561198000000001";
const C = "76561198000004322";
const MINUTE_MS = 60_000;
/** 20 XP of kills: a whole number of XP under every boost, no level-up. */
const BASE_MILLI = 20_000;

type WriteRecord = (
	steamId: string,
	userId: mongoose.Types.ObjectId
) => Promise<unknown>;

let app: App;

beforeAll(async () => {
	app = await setupGameTests(["WelcomeBoost"], { rewardPlugins: true });
}, 120_000);

beforeEach(async () => {
	await clearGameDb();
	clearBoostCache();
});

const ago = (days: number, extraMs = 0) =>
	new Date(Date.now() - days * DAY_MS - extraMs);

const turnOn = (rules: Partial<WelcomeBoostRules> = {}) =>
	ServersConfigModel.updateOne(
		{ key: SERVERS_CONFIG_KEY },
		{ $set: { welcomeBoost: { enabled: true, ...rules } } },
		{ upsert: true }
	);

/** An account that exists already; without `legacyId` it is from the new site. */
async function account(
	steamId: string,
	known: { lastPlayedAt?: Date; legacyId?: number } = {}
) {
	const userId = new mongoose.Types.ObjectId();
	await ProfileModel.create({ ...known, name: "Player", steamId, userId });
	return userId;
}

async function join(steamId: string, sim?: SimServer) {
	const server = sim ?? (await createSimServer(app));
	server.connect(steamId);
	const { responses } = await server.flush();
	return {
		notice: responses[0]?.body?.notices.find(
			(n) => n.kind === "economy.welcomeBoost"
		),
		server,
	};
}

const boostOf = (steamId: string) =>
	WelcomeBoostModel.findOne({ steamId }).lean();

const told = () => NotificationModel.countDocuments({ type: "boost.welcome" });

const daysOf = (row: { endsAt: Date; startsAt: Date } | null) =>
	row ? (row.endsAt.getTime() - row.startsAt.getTime()) / DAY_MS : 0;

describe("who gets it", () => {
	test("a new player: 7 days of +50%, one notice and one notification", async () => {
		await turnOn();
		const { notice, server } = await join(A);
		const row = await boostOf(A);
		expect(row).toMatchObject({ kind: "new", lastPlayedAt: null, pct: 50 });
		expect(daysOf(row)).toBe(7);
		expect(notice).toMatchObject({
			data: { days: 7, kind: "new", pct: 50 },
			steamId: A,
		});
		expect((notice?.data as { text: string } | undefined)?.text).toStartWith(
			"Welcome to Titan! You get +50％ XP for 7 days, until "
		);
		expect(await told()).toBe(1);
		const { body } = await server.snapshot(A, { sections: ["profile"] });
		expect(JSON.stringify(body)).toContain('"welcomeBoost":{"kind":"new"');
		// The next joins change nothing.
		server.disconnect(A);
		await server.flush();
		expect((await join(A)).notice).toBeUndefined();
		expect((await boostOf(A))?.startsAt).toEqual(row?.startsAt as Date);
		expect(await told()).toBe(1);
	});

	test("signed up on the site long ago, first join now: new", async () => {
		await turnOn();
		await account(A);
		await join(A);
		expect((await boostOf(A))?.kind).toBe("new");
	});

	test("off: nobody gets one", async () => {
		await join(A);
		expect(await boostOf(A)).toBeNull();
		expect(await told()).toBe(0);
	});

	test("the one-year limit: one minute short gives nothing, one past gives it", async () => {
		await turnOn();
		await account(A, { lastPlayedAt: ago(365, -MINUTE_MS), legacyId: 11 });
		await account(B, { lastPlayedAt: ago(365, MINUTE_MS), legacyId: 12 });
		await join(A);
		expect(await boostOf(A)).toBeNull();
		const { notice } = await join(B);
		const row = await boostOf(B);
		expect(row?.kind).toBe("returning");
		expect(daysOf(row)).toBe(7);
		expect((notice?.data as { text: string } | undefined)?.text).toStartWith(
			"Welcome back! You get +50％ XP for 7 days, until "
		);
	});

	test("an older account without a date is returning, not new", async () => {
		await turnOn();
		await account(A, { legacyId: 13 });
		await join(A);
		expect(await boostOf(A)).toMatchObject({
			kind: "returning",
			lastPlayedAt: null,
		});
		// No old account number, but time on the old servers.
		await account(B);
		await ServerPlaytimeModel.create({
			legacyId: "old-time",
			steamId: B,
			total: 3600,
		});
		await join(B);
		expect((await boostOf(B))?.kind).toBe("returning");
	});

	test("every record counts, not only the date on the profile", async () => {
		await turnOn();
		const old = ago(800);
		const recent = ago(30);
		const connect = {
			ip: "10.0.0.1:27015",
			map: "cp_dustbowl",
			server: "Titan",
		};
		const records: WriteRecord[] = [
			(steamId) =>
				ServerConnectModel.create({ ...connect, createdAt: recent, steamId }),
			(steamId) =>
				MapPlayerStatModel.create({
					lastPlayedAt: recent,
					mapName: "cp_dustbowl",
					steamId,
				}),
			(steamId) => NovusWaveModel.create({ playedAt: recent, steamId }),
			(steamId, userId) =>
				UserChallengeModel.create({
					challengeId: new mongoose.Types.ObjectId(),
					completedAt: recent,
					legacyId: "old-challenge",
					setId: new mongoose.Types.ObjectId(),
					steamId,
					userId,
				}),
		];
		for (const [i, record] of records.entries()) {
			const steamId = `7656119800000500${i}`;
			// biome-ignore lint/performance/noAwaitInLoops: one player after another
			const userId = await account(steamId, {
				lastPlayedAt: old,
				legacyId: 100 + i,
			});
			await record(steamId, userId);
			await join(steamId);
			expect(await boostOf(steamId), `record ${i}`).toBeNull();
		}
	});
});

describe("never both, never twice", () => {
	test("two joins at the same moment give one boost", async () => {
		await turnOn();
		await account(A);
		const [one, two] = [await createSimServer(app), await createSimServer(app)];
		one.connect(A);
		two.connect(A);
		await Promise.all([one.flush(), two.flush()]);
		await Promise.all([one.drain(), two.drain()]);
		expect(await ServerConnectModel.countDocuments({ steamId: A })).toBe(2);
		expect(await WelcomeBoostModel.countDocuments({})).toBe(1);
		expect((await boostOf(A))?.kind).toBe("new");
		expect(await told()).toBe(1);
	});

	test("the row of the last boost is the only one a player can have", async () => {
		await turnOn();
		const userId = await account(A);
		await WelcomeBoostModel.create({
			endsAt: ago(393),
			kind: "new",
			pct: 50,
			startsAt: ago(400),
			steamId: A,
			userId,
		});
		await join(A);
		expect(await WelcomeBoostModel.countDocuments({})).toBe(1);
		expect((await boostOf(A))?.kind).toBe("returning");
	});

	test("the next one needs another full break after the last", () => {
		const at = new Date("2026-06-01T00:00:00Z");
		const kind = (given: Date | null, last: Date | null, older = true) =>
			welcomeBoostKind({ at, breakDays: 365, given, history: { last, older } });
		const back = (days: number) => new Date(at.getTime() - days * DAY_MS);
		expect(kind(back(364), back(900))).toBeNull();
		expect(kind(back(365), back(900))).toBe("returning");
		expect(kind(back(900), back(10))).toBeNull();
		// A boost was given but nothing else is left: still not new.
		expect(kind(back(900), null, false)).toBe("returning");
		expect(kind(null, null, false)).toBe("new");
		// A join that reaches us after a later one is not the first.
		expect(kind(null, new Date(at.getTime() + 1000))).toBeNull();
	});
});

describe("the XP", () => {
	test("starts with the join and stops at the end", async () => {
		await turnOn({ newDays: 2, newPercent: 30 });
		const userId = await account(A);
		await join(A);
		const row = await boostOf(A);
		const [start, end] = [row?.startsAt as Date, row?.endsAt as Date];
		expect(daysOf(row)).toBe(2);
		const pctAt = async (at: Date, shiftMs = 0) => {
			const moment = new Date(at.getTime() + shiftMs);
			return (await activeWelcomeBoost(userId, moment))?.pct ?? 0;
		};
		expect(await pctAt(start, -1)).toBe(0);
		expect(await pctAt(start)).toBe(30);
		expect(await pctAt(end, -1)).toBe(30);
		expect(await pctAt(end)).toBe(0);
	});

	test("adds up with the other boosts, and is gone after it", async () => {
		await turnOn();
		await account(A);
		await account(B, { lastPlayedAt: ago(1) });
		const sim = await createSimServer(app);
		sim.connect(A);
		sim.connect(B);
		await sim.flush();
		const score = async (steamId: string) =>
			(await ProfileModel.findOne({ steamId }).lean())?.score ?? 0;
		/** What A earns more than B for the same 20 XP on the same server. */
		const more = async () => {
			const before = [await score(A), await score(B)] as const;
			for (const steamId of [A, B]) {
				sim.counter(steamId, "xp:kill", BASE_MILLI);
				sim.flushCounters(steamId);
			}
			await sim.flush();
			const got = (await score(B)) - before[1];
			expect(got).toBeGreaterThanOrEqual(BASE_MILLI / 1000);
			return (await score(A)) - before[0] - got;
		};
		// 50% of the base, whatever other boosts run now: added, not multiplied.
		expect(await more()).toBe(10);
		await WelcomeBoostModel.updateOne(
			{ steamId: A },
			{ $set: { endsAt: new Date(Date.now() - 1000) } }
		);
		expect(await more()).toBe(0);
	});

	test("the end is told in the player's own time zone", () => {
		const until = new Date("2026-12-30T18:00:00Z");
		expect(untilText(until)).toBe("30 Dec, 18:00 UTC");
		expect(untilText(until, "Asia/Singapore")).toBe("31 Dec, 02:00 SGT");
	});
});

describe("the launch step", () => {
	const connected = (steamId: string, createdAt: Date) =>
		ServerConnectModel.create({
			createdAt,
			ip: "10.0.0.1:27015",
			map: "cp_dustbowl",
			server: "Titan",
			steamId,
		});

	test("counts first, writes on request, and never twice", async () => {
		const now = new Date();
		const [day1, day2, day3, day8] = [ago(1), ago(2), ago(3), ago(8)];
		// A join sets `lastPlayedAt` to its own time, as session.start does.
		// New 3 days ago; back 2 days ago after two years; back, date unknown.
		await account(A, { lastPlayedAt: day1 });
		await connected(A, day3);
		await connected(A, day1);
		await account(B, { lastPlayedAt: day2, legacyId: 21 });
		await MapPlayerStatModel.create({
			lastPlayedAt: ago(730),
			mapName: "cp_dustbowl",
			steamId: B,
		});
		await connected(B, day2);
		await account(C, { lastPlayedAt: day2, legacyId: 22 });
		await connected(C, day2);
		// Plays all the time, and one whose first join was 8 days ago.
		const regular = "76561198000004323";
		await account(regular, { lastPlayedAt: day1 });
		await connected(regular, ago(20));
		await connected(regular, day1);
		const early = "76561198000004324";
		await account(early, { lastPlayedAt: day8 });
		await connected(early, day8);

		const counts = { joined: 4, new: 1, played: 1, returning: 2, unknown: 1 };
		expect(await launchWelcomeBoost({ now })).toMatchObject({
			...counts,
			written: 0,
		});
		expect(await WelcomeBoostModel.countDocuments({})).toBe(0);
		expect(await ServersConfigModel.countDocuments({})).toBe(0);

		expect(await launchWelcomeBoost({ now, write: true })).toMatchObject({
			...counts,
			written: 3,
		});
		expect(await boostOf(A)).toMatchObject({ kind: "new", startsAt: now });
		expect(await boostOf(B)).toMatchObject({ kind: "returning" });
		expect(daysOf(await boostOf(C))).toBe(7);
		expect(await told()).toBe(3);

		const later = new Date(now.getTime() + 3_600_000);
		const again = await launchWelcomeBoost({ now: later, write: true });
		expect(again).toMatchObject({ already: 3, launch: now, written: 0 });
		expect(await told()).toBe(3);
		// It is on now: a join gives it, and those who have it get no second one.
		await join("76561198000004325");
		await join(A);
		expect(await WelcomeBoostModel.countDocuments({})).toBe(4);
	});
});
