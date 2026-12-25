// The Maniac title numbers over HTTP (#779): admins only, a reason is needed,
// numbers out of range are refused, and a change is logged.
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
} from "bun:test";
import {
	MANIAC_DEFAULTS,
	MANIAC_SETTINGS_PATH,
	type ManiacAdmin,
} from "@hype/contracts/maniac";

import { clearTestDatabase, resetTestDatabase } from "../testing/db";
import { call, fresh, ServerLogModel, signIn } from "./titles.harness";

const PATH = MANIAC_SETTINGS_PATH;
const REASON = "Fewer hours to start with";
const INPUT = { ...MANIAC_DEFAULTS, minMinutesPerDay: 10, reason: REASON };

beforeAll(async () => {
	await resetTestDatabase();
}, 120_000);

beforeEach(async () => {
	await clearTestDatabase();
	fresh();
});

afterAll(async () => {
	await clearTestDatabase();
});

describe("/api/titles/admin/maniacs", () => {
	test("role matrix: only admin and root", async () => {
		expect((await call("GET", PATH)).status).toBe(401);
		expect((await call("PUT", PATH, null, INPUT)).status).toBe(401);
		for (const role of ["user", "mod"]) {
			// biome-ignore lint/performance/noAwaitInLoops: one role at a time
			const as = await signIn(role);
			expect((await call("GET", PATH, as)).status, role).toBe(403);
			expect((await call("PUT", PATH, as, INPUT)).status, role).toBe(403);
		}
		for (const role of ["admin", "root"]) {
			// biome-ignore lint/performance/noAwaitInLoops: one role at a time
			const as = await signIn(role);
			expect((await call("GET", PATH, as)).status, role).toBe(200);
			expect((await call("PUT", PATH, as, INPUT)).status, role).toBe(200);
		}
	});

	test("starts off with the default numbers", async () => {
		const res = await call("GET", PATH, await signIn("admin"));
		expect(await res.json()).toEqual({
			minimumMinutes: 0,
			recordedDays: 0,
			settings: MANIAC_DEFAULTS,
			titles: [],
			updatedAt: null,
		});
	});

	test("saves the numbers and logs what changed", async () => {
		const admin = await signIn("admin");
		const saved = await call("PUT", PATH, admin, { ...INPUT, enabled: true });
		expect(saved.status).toBe(200);
		const read = await call("GET", PATH, admin);
		const { settings, updatedAt } = (await read.json()) as ManiacAdmin;
		expect(settings).toEqual({
			...MANIAC_DEFAULTS,
			enabled: true,
			minMinutesPerDay: 10,
		});
		expect(updatedAt).not.toBeNull();
		const logs = await ServerLogModel.find({ actorId: admin.userId }).lean();
		expect(logs).toHaveLength(1);
		expect(logs[0]?.message).toContain("enabled false to true");
		expect(logs[0]?.message).toContain("minMinutesPerDay 20 to 10");
		expect(logs[0]?.message).toContain(REASON);
	});

	test("refuses numbers out of range and a missing reason", async () => {
		const admin = await signIn("admin");
		const bad = [
			{ ...INPUT, reason: undefined },
			{ ...INPUT, windowDays: 31 },
			{ ...INPUT, graceDays: 8 },
			{ ...INPUT, minHolders: 0 },
			{ ...INPUT, topPlayers: 1.5 },
		];
		const answers = await Promise.all(
			bad.map((body) => call("PUT", PATH, admin, body))
		);
		expect(answers.map((res) => res.status)).toEqual(bad.map(() => 400));
		const read = await call("GET", PATH, admin);
		expect(((await read.json()) as ManiacAdmin).updatedAt).toBeNull();
	});
});
