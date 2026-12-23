// The Legends contribution ledger (#870): the fold writes what it applies to
// the pool into `legends_ledger` before it deletes the deltas, batched per
// player, kind, code, minute and source; a second fold adds nothing, and
// deltas after the final blow stay out. The class, weapon and team the plugin
// adds to a key or to `legend.killed` land on the rows (#1118).
//
// Run: bun test src/services/legends/ledger-fold.test.ts
import {
	beforeAll,
	beforeEach,
	describe,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";
import { rotationTurnAt } from "@hype/contracts/legends-hunt";
import {
	LegendBossModel,
	LegendDamageModel,
	LegendDeltaModel,
	LegendHuntModel,
	LegendLedgerModel,
	mongoose,
} from "@hype/db";

import type { App } from "../../app";
import { clearGameDb, setupGameTests } from "../game/testing/setup";
import { createSimServer, type SimServer } from "../game/testing/sim";
import { foldLegend, requestLegendFold } from "./fold";

setDefaultTimeout(30_000);

const A = "76561198000008701";
const DAY = 86_400_000;
type Id = mongoose.Types.ObjectId;

let app: App;
let sim: SimServer;

beforeAll(async () => {
	app = await setupGameTests([
		"LegendBoss",
		"LegendDamage",
		"LegendDelta",
		"LegendHunt",
		"LegendLedger",
		"LegendOrderTick",
	]);
}, 120_000);

beforeEach(async () => {
	await clearGameDb();
	sim = await createSimServer(app);
});

/** A live hunt with one awake soldier legend, the rotation's target (#871). */
async function seedBoss(maxHealth = 1_000_000): Promise<Id> {
	const now = Date.now();
	const hunt = await LegendHuntModel.create({
		endsAt: new Date(now + 20 * DAY),
		launchAt: new Date(now - DAY),
		season: 1,
	});
	const boss = await LegendBossModel.create({
		className: "soldier",
		hunt: hunt._id,
		maxHealth,
		name: "Legend 1",
		robotHealth: 40_000,
		season: 1,
		slot: rotationTurnAt(new Date(now), []).slot,
		steamId: "76561198000000101",
		team: "blu",
		wakesAt: new Date(now - DAY),
	});
	return boss._id;
}

async function play(counters: Record<string, number>) {
	for (const [key, delta] of Object.entries(counters)) {
		sim.counter(A, key, delta);
	}
	sim.flushCounters(A);
	await sim.drain();
}

async function ledgerOf(bossId: Id) {
	await requestLegendFold(String(bossId));
	expect(await LegendDeltaModel.countDocuments({ bossId })).toBe(0);
	return await LegendLedgerModel.find({ bossId }).sort({ kind: 1 }).lean();
}

describe("legends ledger", () => {
	test("hits, play and a robot kill land in the ledger once", async () => {
		const bossId = await seedBoss();
		sim.connect(A, undefined, sim.now() - 15);
		await sim.drain();
		await play({
			[`legend:${String(bossId)}`]: 900,
			"legend:do:assist": 2,
			"legend:do:kill": 4,
		});
		sim.emit(
			"legend.killed",
			null,
			{ killer: A, legendId: String(bossId), remaining: 100 },
			{ immediate: true }
		);
		await sim.flush();
		const rows = await ledgerOf(bossId);
		// Summed per kind: the events may straddle a minute.
		const totalOf = (kind: string, field: "amount" | "units") =>
			rows.filter((r) => r.kind === kind).reduce((acc, r) => acc + r[field], 0);
		expect(totalOf("damage", "amount")).toBe(900);
		expect(rows.find((r) => r.kind === "damage")?.code).toBe("boss_damage");
		expect(totalOf("kill", "units")).toBe(4);
		expect(totalOf("assist", "units")).toBe(2);
		// 100 left + 0.2% of 1,000,000.
		expect(totalOf("legendKill", "amount")).toBe(2100);
		for (const row of rows) {
			expect(row.steamId).toBe(A);
			expect(row.serverId).not.toBeNull();
			expect(row.minute.getUTCSeconds()).toBe(0);
		}
		const boss = await LegendBossModel.findById(bossId).lean();
		const total = rows.reduce((sum, r) => sum + r.amount, 0);
		expect(total).toBe(boss?.damage ?? -1);
		// A fold with nothing pending adds nothing.
		expect((await foldLegend(bossId)).folded).toBe(0);
		const again = await LegendLedgerModel.find({ bossId }).lean();
		expect(again.reduce((sum, r) => sum + r.amount, 0)).toBe(total);
	});

	test("deltas of one bucket add up; a heal has no player", async () => {
		const bossId = await seedBoss();
		const at = new Date("2026-12-19T10:00:30Z");
		const userId = new mongoose.Types.ObjectId();
		const hit = { at, bossId, kind: "damage", steamId: A, userId };
		await LegendDeltaModel.insertMany([
			{ ...hit, delta: 100, units: 100 },
			{ ...hit, at: new Date("2026-12-19T10:00:59Z"), delta: 50, units: 50 },
			{ ...hit, at: new Date("2026-12-19T10:01:00Z"), delta: 25, units: 25 },
			{ at, bossId, delta: -40, kind: "heal", units: 1 },
		]);
		await foldLegend(bossId);
		const rows = await LegendLedgerModel.find({ bossId })
			.sort({ minute: 1, amount: -1 })
			.lean();
		expect(
			rows.map((r) => [r.kind, r.minute.toISOString(), r.amount, r.events])
		).toEqual([
			["damage", "2026-12-19T10:00:00.000Z", 150, 2],
			["heal", "2026-12-19T10:00:00.000Z", -40, 1],
			["damage", "2026-12-19T10:01:00.000Z", 25, 1],
		]);
		expect(rows[1]?.steamId).toBeNull();
	});

	test("deltas after the final blow stay out of the ledger", async () => {
		const bossId = await seedBoss(1000);
		const userId = new mongoose.Types.ObjectId();
		const hit = { bossId, kind: "damage", steamId: A, userId };
		await LegendDeltaModel.insertMany([
			{ ...hit, delta: 600 },
			{ ...hit, delta: 500 },
			{ ...hit, delta: 70 },
		]);
		await foldLegend(bossId);
		const rows = await LegendLedgerModel.find({ bossId }).lean();
		expect(rows.reduce((sum, r) => sum + r.amount, 0)).toBe(1100);
		expect(rows.reduce((sum, r) => sum + r.events, 0)).toBe(2);
	});
});

type LedgerRow = Awaited<ReturnType<typeof ledgerOf>>[number];

/** A kind's amount and units per detail (`class|weapon|team`), summed over minutes. */
/** Amount and units per class|weapon|team key; a key may be missing. */
function byDetail(
	rows: LedgerRow[],
	kind: string
): Partial<Record<string, { amount: number; units: number }>> {
	const out: Record<string, { amount: number; units: number }> = {};
	for (const r of rows.filter((row) => row.kind === kind)) {
		const key = [r.className ?? "", r.weapon ?? "", r.team ?? ""].join("|");
		const sum = out[key] ?? { amount: 0, units: 0 };
		sum.amount += r.amount;
		sum.units += r.units;
		out[key] = sum;
	}
	return out;
}

function killed(bossId: Id, extra: Record<string, unknown>) {
	sim.emit(
		"legend.killed",
		null,
		{ killer: A, legendId: String(bossId), remaining: 100, ...extra },
		{ immediate: true }
	);
}

describe("class, weapon and team (#1118)", () => {
	test("detail keys land on their own rows; old keys and bad parts count with none", async () => {
		const bossId = await seedBoss();
		const id = String(bossId);
		sim.connect(A, undefined, sim.now() - 15);
		await sim.drain();
		await play({
			[`legend:${id}`]: 100,
			[`legend:${id}:soldier:18:red`]: 200,
			[`legend:${id}:Soldier:205:red`]: 300,
			[`legend:${id}:wizard:abc:green`]: 50,
			[`legend:${id}:medic:x:blu`]: 40,
			// Too many parts for a robot hit: not a legend key.
			[`legend:${id}:spy:1:red:extra`]: 999,
			"legend:do:kill": 1,
			"legend:do:kill:scout:13:blu": 3,
		});
		const rows = await ledgerOf(bossId);
		expect(byDetail(rows, "damage")).toEqual({
			"||": { amount: 150, units: 150 },
			"medic||blu": { amount: 40, units: 40 },
			"soldier|18|red": { amount: 200, units: 200 },
			"soldier|205|red": { amount: 300, units: 300 },
		});
		// The 4 kills' damage is of all 4, shared 3 to 1.
		const kills = byDetail(rows, "kill");
		expect(Object.keys(kills).sort()).toEqual(["scout|13|blu", "||"]);
		expect(kills["scout|13|blu"]?.units).toBe(3);
		expect(kills["||"]?.units).toBe(1);
		const killDamage = kills["||"]?.amount ?? 0;
		expect(killDamage).toBeGreaterThan(0);
		expect(kills["scout|13|blu"]?.amount).toBe(3 * killDamage);
		const player = await LegendDamageModel.findOne({
			bossId,
			steamId: A,
		}).lean();
		expect(player?.damage).toBe(690 + 4 * killDamage);
	});

	test("legend.killed gives the killer's class, weapon and team", async () => {
		const bossId = await seedBoss();
		sim.connect(A, undefined, sim.now() - 15);
		await sim.drain();
		killed(bossId, {
			killerClass: "heavy",
			killerTeam: "red",
			killerWeapon: 424,
		});
		await sim.flush();
		const rows = await ledgerOf(bossId);
		// 100 left + 0.2% of 1,000,000.
		expect(byDetail(rows, "legendKill")).toEqual({
			"heavy|424|red": { amount: 2100, units: 1 },
		});
	});

	test("a killer field that does not read is not known; the kill counts", async () => {
		const bossId = await seedBoss();
		sim.connect(A, undefined, sim.now() - 15);
		await sim.drain();
		killed(bossId, {
			killerClass: "sniper",
			killerTeam: "green",
			killerWeapon: -5,
		});
		await sim.flush();
		const rows = await ledgerOf(bossId);
		expect(byDetail(rows, "legendKill")).toEqual({
			"sniper||": { amount: 2100, units: 1 },
		});
	});

	test("keys that differ only in the detail share one cap", async () => {
		const bossId = await seedBoss();
		const id = String(bossId);
		sim.connect(A, undefined, sim.now() - 15);
		await sim.drain();
		// The cap is 90,000 a minute plus a 90,000 burst: about 112,500 after 15 s.
		await play({
			[`legend:${id}:pyro:21:blu`]: 100_000,
			[`legend:${id}:soldier:18:red`]: 100_000,
		});
		await requestLegendFold(id);
		const player = await LegendDamageModel.findOne({
			bossId,
			steamId: A,
		}).lean();
		expect(player?.damage ?? 0).toBeGreaterThan(100_000);
		expect(player?.damage ?? 0).toBeLessThan(120_000);
	});
});
