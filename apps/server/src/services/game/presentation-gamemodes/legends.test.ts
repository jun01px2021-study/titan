// Defeat the 7 Legends as a community boss fight: everything players do on
// any server (`legend:do:<code>` counters) and every finished contract hits
// the legend at the front, at the rate of the shared damage table
// (@hype/contracts/legends-damage), doubled on its weak point, then by the
// legend's phase and vote modifier (@hype/contracts/legends-fight). A robot
// kill takes its chunk of the bar, and play ticks today's orders. The plugin's
// list of codes matches the table.
//
// Run: bun test src/services/game/presentation-gamemodes/legends.test.ts
import {
	beforeAll,
	beforeEach,
	describe,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";
import { readFileSync } from "node:fs";
import { join as joinPath } from "node:path";
import {
	LEGEND_DAMAGE_RULES,
	LEGEND_WEAK_POINT_BASE,
	legendOrderCodes,
	rotationTurnAt,
} from "@hype/contracts/legends-hunt";
import {
	ContractModel,
	ContractOfferModel,
	ContractRunModel,
	ContractTaskModel,
	GameContractMetaModel,
	LawModuleModel,
	LegendBossModel,
	LegendDamageModel,
	LegendDeltaModel,
	LegendHuntModel,
	LegendOrderTickModel,
	type mongoose,
} from "@hype/db";

import type { App } from "../../../app";
import { requestLegendFold } from "../../legends/fold";
import { clearGameDb, setupGameTests } from "../testing/setup";
import { createSimServer, type SimServer } from "../testing/sim";
import { isLegendPlayCode } from "./legends";

setDefaultTimeout(30_000);

const A = "76561198000004321";
const DAY = 86_400_000;
const PLAY_CODES_RE = /g_sLegendPlayCodes\[\]\[\] =\s*\{([^}]*)\}/u;
const QUOTED_RE = /"([a-z_]+)"/gu;
type Id = mongoose.Types.ObjectId;

let app: App;
let sim: SimServer;

beforeAll(async () => {
	app = await setupGameTests([
		"Contract",
		"ContractOffer",
		"ContractRun",
		"ContractTask",
		"GameContractMeta",
		"LawModule",
		"LegendBoss",
		"LegendDamage",
		"LegendDelta",
		"LegendHunt",
		"LegendOrderTick",
	]);
}, 120_000);

beforeEach(async () => {
	await clearGameDb();
	sim = await createSimServer(app);
});

/**
 * A live hunt: the target of the rotation's turn now (#871, an engineer) and
 * the legend of the slot after it (a soldier), both awake.
 */
async function seedHunt(): Promise<{ front: Id; second: Id }> {
	const now = Date.now();
	const target = rotationTurnAt(new Date(now), []).slot;
	const hunt = await LegendHuntModel.create({
		endsAt: new Date(now + 20 * DAY),
		launchAt: new Date(now - DAY),
		season: 1,
	});
	const boss = (slot: number, className: string, wakesIn: number) => ({
		className,
		hunt: hunt._id,
		maxHealth: 1_000_000,
		name: `Legend ${slot}`,
		robotHealth: 40_000,
		season: 1,
		slot,
		steamId: `7656119800000010${slot}`,
		team: "blu",
		wakesAt: new Date(now + wakesIn),
	});
	const [front, second] = await LegendBossModel.insertMany([
		boss(target, "engineer", -DAY),
		boss((target % 7) + 1, "soldier", -DAY / 2),
	]);
	if (!(front && second)) {
		throw new Error("no bosses");
	}
	return { front: front._id, second: second._id };
}

async function join(steamId: string) {
	sim.connect(steamId, undefined, sim.now() - 15);
	await sim.drain();
}

/** The player's damage and the pool's (after the fold of pending rows). */
async function damageOn(bossId: Id): Promise<{ player: number; pool: number }> {
	await requestLegendFold(String(bossId));
	const row = await LegendDamageModel.findOne({ bossId, steamId: A }).lean();
	const boss = await LegendBossModel.findById(bossId, { damage: 1 }).lean();
	expect(await LegendDeltaModel.countDocuments({ bossId })).toBe(0);
	return { player: row?.damage ?? 0, pool: boss?.damage ?? 0 };
}

async function play(counters: Record<string, number>) {
	for (const [key, delta] of Object.entries(counters)) {
		sim.counter(A, key, delta);
	}
	sim.flushCounters(A);
	await sim.drain();
}

describe("legend:do:<code>", () => {
	test("play hits the front legend at the table rate, weak point doubled", async () => {
		const { front, second } = await seedHunt();
		await join(A);
		await play({
			"legend:do:boss_damage": 500,
			"legend:do:capture_point": 1,
			"legend:do:destroy_building": 2,
			"legend:do:heal": 45,
			"legend:do:ignite": 3,
			"legend:do:kill": 4,
			"legend:do:taunt_kill": 9,
		});
		// In the armour phase: kill 4×25 ×0.8 + capture 200 ×0.8 + 2 buildings
		// ×50 ×2 (the engineer's weak point, no armour) + heal 45/20 → 2 ×0.8;
		// boss_damage, a weak point of another class (ignite) and unknown codes
		// deal nothing.
		const expected = 80 + 160 + 200 + 1;
		expect(await damageOn(front)).toEqual({
			player: expected,
			pool: expected,
		});
		expect(await damageOn(second)).toEqual({ player: 0, pool: 0 });
	});

	test("the weak point phase triples the weak point, Rally adds a quarter", async () => {
		const { front } = await seedHunt();
		await LegendBossModel.updateOne(
			{ _id: front },
			{ $set: { modifier: "rally", phase: "weakPoint" } }
		);
		await join(A);
		await play({ "legend:do:destroy_building": 2, "legend:do:kill": 4 });
		// kill 100 ×1.25 + buildings 100 ×2 ×1.5 ×1.25
		expect(await damageOn(front)).toEqual({ player: 500, pool: 500 });
	});

	test("play ticks what today's orders ask for", async () => {
		const { front } = await seedHunt();
		await join(A);
		await play({
			"legend:do:assist": 2,
			"legend:do:capture_point": 1,
			"legend:do:destroy_tank": 1,
			"legend:do:heal": 300,
			"legend:do:kill": 3,
		});
		const ticks = await LegendOrderTickModel.find({ bossId: front }).lean();
		// The day of the event (the launch was a day ago, to the second).
		const day = ticks[0]?.day ?? -1;
		const codes = legendOrderCodes(String(front), day);
		expect(ticks.map((t) => t.code).sort()).toEqual(
			codes.filter((c) => c !== "robot").sort()
		);
		expect(ticks.every((t) => t.day === day)).toBe(true);
	});

	test("only the rotation's target takes the hits", async () => {
		const { front, second } = await seedHunt();
		await join(A);
		await play({ "legend:do:destroy_tank": 1 });
		expect(await damageOn(front)).toEqual({ player: 400, pool: 400 });
		expect(await damageOn(second)).toEqual({ player: 0, pool: 0 });
	});

	test("the target fell: the next one standing takes the hits (#1614)", async () => {
		const { front, second } = await seedHunt();
		const boss = await LegendBossModel.findById(front, { slot: 1 }).lean();
		const beatenAt = new Date(Date.now() - 60_000);
		const { slot } = rotationTurnAt(new Date(), [
			{ beatenAt, slot: boss?.slot ?? 0 },
		]);
		await LegendBossModel.updateOne({ _id: front }, { $set: { beatenAt } });
		await LegendBossModel.updateOne({ _id: second }, { $set: { slot } });
		await join(A);
		await play({ "legend:do:destroy_tank": 1 });
		expect(await damageOn(front)).toEqual({ player: 0, pool: 0 });
		expect(await damageOn(second)).toEqual({ player: 400, pool: 400 });
	});
});

describe("legend.killed", () => {
	test("the robot's health left and the kill chunk go to the killer", async () => {
		const { front } = await seedHunt();
		await join(A);
		sim.emit(
			"legend.killed",
			null,
			{ killer: A, legendId: String(front), remaining: 5000 },
			{ immediate: true }
		);
		await sim.flush();
		// 5000 left + 0.2% of 1,000,000
		expect(await damageOn(front)).toEqual({ player: 7000, pool: 7000 });
		expect(
			await LegendOrderTickModel.countDocuments({
				bossId: front,
				code: "robot",
			})
		).toBe(1);
	});
});

describe("finish_contract", () => {
	test("a finished contract hits the front legend for 1000 (800 through armour)", async () => {
		const { front } = await seedHunt();
		await join(A);
		const [kill] = await LawModuleModel.insertMany([{ code: "kill" }]);
		const contract = await ContractModel.create({ enabled: true, name: "Run" });
		await GameContractMetaModel.create({
			category: "job",
			contractId: contract._id,
			level: 3,
			tier: null,
			timeLimitSeconds: 3600,
		});
		await ContractTaskModel.create({
			contractId: contract._id,
			description: "Kills",
			goal: 5,
			lawModuleId: kill?._id,
		});
		const offer = await ContractOfferModel.create({
			contractId: contract._id,
			expiresAt: new Date(Date.now() + DAY),
			slot: 0,
			stockedAt: new Date(),
		});
		sim.emit(
			"contracts.accept",
			A,
			{ offerId: String(offer._id) },
			{ immediate: true }
		);
		await sim.flush();
		const run = await ContractRunModel.findOne({ status: "active" }).lean();
		const task = await ContractTaskModel.findOne({ runId: run?._id }).lean();
		expect(task).not.toBeNull();
		await play({ [`contract:${run?._id}:${task?._id}`]: 5 });
		expect((await ContractRunModel.findById(run?._id).lean())?.status).toBe(
			"complete"
		);
		expect(await damageOn(front)).toEqual({ player: 800, pool: 800 });
	});
});

describe("plugin codes", () => {
	test("titan-legends reports exactly the codes the API counts", () => {
		const source = readFileSync(
			joinPath(
				import.meta.dir,
				"../../../../../../game/tf/addons/sourcemod/scripting/titan-legends/pure.sp"
			),
			"utf8"
		);
		const list = PLAY_CODES_RE.exec(source)?.[1] ?? "";
		const plugin = [...list.matchAll(QUOTED_RE)].map((m) => m[1]).sort();
		const api = [
			...LEGEND_DAMAGE_RULES.map((r) => r.code),
			...Object.keys(LEGEND_WEAK_POINT_BASE),
		]
			.filter(isLegendPlayCode)
			.sort();
		expect(plugin).toEqual([...new Set(api)]);
	});
});
