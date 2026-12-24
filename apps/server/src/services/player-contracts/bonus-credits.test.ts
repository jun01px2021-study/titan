// Bonus steps with credits of their own (#1795): the author pays for every
// bonus of every slot up front, a turn-in pays the reward plus the bonuses the
// run finished (also those finished after the needed tasks), once under
// retries, and what nobody earned goes back when the contract ends. A contract
// from before pays exactly as it did. `expectBalanced` holds the ledger to the
// contract in every end state.
import "./player-jobs-on.testing";
import {
	beforeAll,
	beforeEach,
	describe,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";

import {
	PLAYER_CONTRACT_LIMITS as L,
	type PlayerContractCreateInput,
} from "@hype/contracts/player-contracts";
import {
	ContractOfferModel,
	ContractRunModel,
	ContractTaskModel,
	type mongoose,
	PlayerContractModel,
	PlayerContractPayoutModel,
} from "@hype/db";
import { ContractsSectionSchema } from "@hype/game-contract";

import type { App } from "../../app";
import { tasksOf } from "../game/challenges-contracts/contract-info";
import { contractOfferDetail } from "../game/challenges-contracts/contract-offers";
import { clearGameDb, setupGameTests } from "../game/testing/setup";
import { createSimServer, type SimServer } from "../game/testing/sim";
import { hubTaskOf, taskRules } from "../progression/hub/hub-tasks";
import { createPlayerContract } from "./create";
import { runPlayerContractLifecycle, settleIfDone } from "./lifecycle";
import { approveContract, rejectContract } from "./review";
import {
	creditsOf,
	DAY,
	design,
	expectBalanced,
	makeProfile,
	qualify,
	STAFF,
	seedLaw,
} from "./test-helpers";

setDefaultTimeout(60_000);

type Id = mongoose.Types.ObjectId;
type Steps = PlayerContractCreateInput["tasks"];

const AUTHOR = "76561198000004321";
const B = "76561198000000001";
const C = "76561198000000002";
const START = 100_000;

const ANY = { classes: [], gamemodes: [], maps: [], teams: [] };
/** 10 kills are needed; 2,000 damage pays $5 and 2,000 healing pays $3. */
const STEPS: Steps = [
	{ ...ANY, code: "kill", goal: 10 },
	{ ...ANY, bonus: true, bonusCents: 500, code: "damage", goal: 2000 },
	{ ...ANY, bonus: true, bonusCents: 300, code: "heal", goal: 2000 },
];
/** The same tasks as they were posted before bonuses had credits. */
const OLD_STEPS: Steps = [
	{ ...ANY, code: "kill", goal: 10 },
	{ ...ANY, bonus: true, code: "damage", goal: 2000 },
	{ ...ANY, bonus: true, code: "heal", goal: 2000 },
];
const KILLS = 0;
const DAMAGE = 1;
const HEALING = 2;

let app: App;
let sim: SimServer;

beforeAll(async () => {
	app = await setupGameTests([
		"ContractOffer",
		"ContractRun",
		"ContractTask",
		"GameContractMeta",
		"LawModule",
		"PlayerContract",
		"PlayerContractAuthor",
		"PlayerContractPayout",
	]);
}, 120_000);

beforeEach(async () => {
	await clearGameDb();
	await seedLaw();
	sim = await createSimServer(app);
});

async function join(steamId: string) {
	sim.connect(steamId, undefined, sim.now() - 15);
	await sim.heartbeat();
	await sim.drain();
}

async function emit(type: string, steamId: string, payload: object) {
	const row = sim.emit(type, steamId, payload as Record<string, unknown>, {
		immediate: true,
	});
	return (await sim.flush()).results.get(sim.eventId(row.seq));
}

async function held(steamId: string) {
	const snap = await sim.snapshot(steamId, { sections: ["contracts"] });
	const sections = snap.body?.sections as Record<string, unknown> | undefined;
	const { active } = ContractsSectionSchema.parse(sections?.contracts);
	if (!active) {
		throw new Error("no contract held");
	}
	return active;
}

/** A live contract ($20 x 3, two paying bonuses) that B and C may take. */
async function liveJob(over: Parameters<typeof design>[0] = {}) {
	await join(AUTHOR);
	await join(B);
	await join(C);
	const authorId = await qualify({ steamId: AUTHOR }, { credits: START });
	const bId = await qualify({ steamId: B }, { days: 7, level: 5 });
	const cId = await qualify({ steamId: C }, { days: 7, level: 5 });
	const { contract } = await createPlayerContract(
		String(authorId),
		design({ tasks: STEPS, ...over })
	);
	await approveContract(contract.id, STAFF, "Looks fine");
	const pc = await PlayerContractModel.findById(contract.id).lean();
	if (!pc) {
		throw new Error("no contract");
	}
	return { authorId, bId, cId, contract, pc };
}

async function accept(steamId: string, contractId: Id) {
	const offer = await ContractOfferModel.findOne({ contractId }).lean();
	await emit("contracts.accept", steamId, {
		contractId: String(contractId),
		offerId: String(offer?._id),
	});
	return (await held(steamId)).runId;
}

/** Queue progress of tasks of the held run: `[task, points]`. */
async function count(steamId: string, ...points: [number, number][]) {
	const { runId, tasks } = await held(steamId);
	for (const [i, n] of points) {
		sim.counter(steamId, `contract:${runId}:${tasks[i]?.id}`, n);
	}
	sim.flushCounters(steamId);
}

/** Take the contract and finish these tasks of it. */
async function finish(steamId: string, contractId: Id, tasks: number[]) {
	const runId = await accept(steamId, contractId);
	const goals = (await held(steamId)).tasks.map((t) => t.goal);
	await count(
		steamId,
		...tasks.map((i): [number, number] => [i, goals[i] ?? 0])
	);
	await sim.flush();
	return runId;
}

const rewardLabels = async (steamId: string) =>
	(await held(steamId)).rewards.map((r) => r.label);

describe("paid up front", () => {
	test("the pool and the fee hold every bonus of every slot", async () => {
		const { authorId, contract, pc } = await liveJob();
		expect(pc.bonusCents).toBe(800);
		expect(pc.poolCents).toBe((2000 + 800) * 3);
		expect(pc.escrowCents).toBe(8400);
		expect(pc.feeCents).toBe(840);
		expect(await creditsOf(authorId)).toBe(START - 9240);
		expect(contract.tasks.map((t) => t.bonusCents)).toEqual([
			undefined,
			500,
			300,
		]);
		await expectBalanced(pc._id);
	});

	test("a rejection gives all of it back, the fee too", async () => {
		const { userId } = await makeProfile({ credits: START });
		const { contract } = await createPlayerContract(
			String(userId),
			design({ tasks: STEPS })
		);
		expect(await creditsOf(userId)).toBe(START - 9240);
		const res = await rejectContract(contract.id, STAFF, "Not this one");
		expect(res.refundedCents).toBe(9240);
		expect(await creditsOf(userId)).toBe(START);
	});

	test("the limits count the reward and the bonuses together", async () => {
		const { userId } = await makeProfile({ credits: 10_000_000 });
		const refusal = async (over: Parameters<typeof design>[0]) => {
			try {
				await createPlayerContract(String(userId), design(over));
				return "";
			} catch (error) {
				return (error as Error).message;
			}
		};
		const bonusOf = (bonusCents: number): Steps => [
			{ ...ANY, code: "kill", goal: 10 },
			{ ...ANY, bonus: true, bonusCents, code: "damage", goal: 2000 },
		];
		expect(
			await refusal({
				rewardCents: L.rewardMaxCents - 400,
				slots: 1,
				tasks: bonusOf(500),
			})
		).toContain("limit per completion");
		// $400 x 25 is the whole pool; $1 of bonus is over it.
		const full = L.poolMaxCents / 25;
		expect(
			await refusal({ rewardCents: full, slots: 25, tasks: bonusOf(100) })
		).toContain("limit per contract");
		expect(
			await refusal({ rewardCents: 0, slots: 1, tasks: bonusOf(500) })
		).toContain("Add credits or at least one item");
		expect(
			await refusal({
				tasks: [{ ...ANY, bonusCents: 500, code: "kill", goal: 10 }],
			})
		).toBe("Task 1: only a bonus has its own credits.");
		expect(await PlayerContractModel.countDocuments()).toBe(0);
		expect(await creditsOf(userId)).toBe(10_000_000);
		// Exactly at both limits is fine, and counts whole for the day.
		const atLimit = {
			rewardCents: L.rewardMaxCents - 500,
			slots: 10,
			tasks: bonusOf(500),
		};
		expect(await refusal(atLimit)).toBe("");
		expect(await refusal(atLimit)).toBe("");
		expect(
			await refusal({ rewardCents: 100, slots: 1, tasks: bonusOf(100) })
		).toContain("per day (UTC)");
	});
});

describe("paid at the turn-in", () => {
	for (const [name, tasks, cents] of [
		["none", [KILLS], 2000],
		["some", [KILLS, HEALING], 2300],
		["all", [KILLS, DAMAGE, HEALING], 2800],
	] as const) {
		test(`${name} of the bonuses done`, async () => {
			const { authorId, bId, pc } = await liveJob();
			const runId = await finish(B, pc.contractId, [...tasks]);
			expect((await held(B)).status).toBe("complete");
			const paid = await emit("contracts.turnIn", B, { runId });
			expect(paid?.status).toBe("applied");
			expect(await creditsOf(bId)).toBe(cents);
			expect(await creditsOf(authorId)).toBe(START - 9240);
			const row = await PlayerContractPayoutModel.findOne().lean();
			expect(row?.cents).toBe(cents);
			expect(row?.bonusCents).toBe(cents - 2000);
			const after = await expectBalanced(pc._id);
			expect(after.escrowCents).toBe(8400 - cents);
		});
	}

	test("a bonus still counts after the needed tasks, until the turn-in", async () => {
		const { bId, pc } = await liveJob();
		const runId = await finish(B, pc.contractId, [KILLS]);
		const done = await ContractRunModel.findById(runId).lean();
		expect(done?.status).toBe("complete");
		await count(B, [DAMAGE, 1500]);
		await sim.flush();
		const late = await held(B);
		expect(late.tasks.map((t) => t.progress)).toEqual([10, 1500, 0]);
		// What titan-contracts needs to keep counting them.
		expect(late.tasks.map((t) => t.bonusCents)).toEqual([undefined, 500, 300]);
		expect(late.tasks[DAMAGE]?.filter).toBeDefined();
		await count(B, [DAMAGE, 1500]);
		await sim.flush();
		const after = await ContractRunModel.findById(runId).lean();
		expect(after?.status).toBe("complete");
		expect(after?.completedAt).toEqual(done?.completedAt as Date);
		expect((await held(B)).tasks.map((t) => t.progress)).toEqual([10, 2000, 0]);
		await emit("contracts.turnIn", B, { runId });
		expect(await creditsOf(bId)).toBe(2500);
		// Paid: healing sent now is of a run nobody holds.
		const task = await ContractTaskModel.findOne({
			"data.code": "heal",
			runId: done?._id as Id,
		}).lean();
		sim.counter(B, `contract:${runId}:${String(task?._id)}`, 2000);
		sim.flushCounters(B);
		await sim.flush();
		expect((await ContractTaskModel.findById(task?._id).lean())?.progress).toBe(
			0
		);
		expect(await creditsOf(bId)).toBe(2500);
		await expectBalanced(pc._id);
	});

	test("a bonus finished after the time limit pays nothing", async () => {
		const { bId, pc } = await liveJob();
		const runId = await finish(B, pc.contractId, [KILLS]);
		const hours = (n: number) => new Date(Date.now() - n * 3_600_000);
		await ContractRunModel.updateOne(
			{ _id: runId },
			{ $set: { acceptedAt: hours(25), completedAt: hours(2) } }
		);
		await count(B, [DAMAGE, 2000]);
		await sim.flush();
		expect((await held(B)).tasks.map((t) => t.progress)).toEqual([10, 0, 0]);
		await emit("contracts.turnIn", B, { runId });
		expect(await creditsOf(bId)).toBe(2000);
		await expectBalanced(pc._id);
	});

	test("the last bonus and the turn-in in one batch, sent three times at once", async () => {
		const { bId, pc } = await liveJob();
		const runId = await finish(B, pc.contractId, [KILLS]);
		await count(B, [DAMAGE, 2000]);
		sim.emit("contracts.turnIn", B, { runId }, { immediate: true });
		await sim.flush({ concurrent: 3 });
		await sim.drain();
		sim.emit("contracts.turnIn", B, { runId }, { immediate: true });
		await sim.flush({ duplicate: true });
		expect(await creditsOf(bId)).toBe(2500);
		expect(await PlayerContractPayoutModel.countDocuments()).toBe(1);
		const after = await expectBalanced(pc._id);
		expect(after.escrowCents).toBe(8400 - 2500);
	});

	test("two players turn in at the same moment: each gets their own bonuses", async () => {
		const { bId, cId, pc } = await liveJob();
		const runs = {
			[B]: await finish(B, pc.contractId, [KILLS, DAMAGE, HEALING]),
			[C]: await finish(C, pc.contractId, [KILLS]),
		};
		for (const [steamId, runId] of Object.entries(runs)) {
			sim.emit("contracts.turnIn", steamId, { runId }, { immediate: true });
		}
		await sim.flush({ concurrent: 3 });
		await sim.drain();
		expect(await creditsOf(bId)).toBe(2800);
		expect(await creditsOf(cId)).toBe(2000);
		const after = await expectBalanced(pc._id);
		expect(after.completions).toBe(2);
		expect(after.escrowCents).toBe(8400 - 4800);
	});
});

describe("when the contract ends", () => {
	test("unearned bonuses and unused slots go back, once", async () => {
		const { authorId, bId, pc } = await liveJob();
		const runId = await finish(B, pc.contractId, [KILLS, DAMAGE]);
		await emit("contracts.turnIn", B, { runId });
		const later = new Date(Date.now() + 8 * DAY);
		await PlayerContractModel.updateOne(
			{ _id: pc._id },
			{ $set: { status: "ended" } }
		);
		const settled = await Promise.all([
			settleIfDone(pc._id, later),
			settleIfDone(pc._id, later),
		]);
		expect(settled.filter(Boolean)).toHaveLength(1);
		await runPlayerContractLifecycle(later);
		const after = await expectBalanced(pc._id);
		expect(after.status).toBe("ended");
		expect(after.escrowCents).toBe(0);
		expect(after.paidCents).toBe(2500);
		expect(after.refundedCents).toBe(8400 - 2500);
		const author = await creditsOf(authorId);
		expect(author).toBe(START - 840 - 2500);
		// Nothing made, nothing lost: all that is gone is the fee.
		expect(author + (await creditsOf(bId)) + after.feeCents).toBe(START);
	});

	test("every slot paid without its bonuses: their credits go back", async () => {
		const { authorId, bId, pc } = await liveJob({ slots: 1 });
		const runId = await finish(B, pc.contractId, [KILLS]);
		await emit("contracts.turnIn", B, { runId });
		await runPlayerContractLifecycle(new Date());
		const after = await expectBalanced(pc._id);
		expect(after.refundedCents).toBe(800);
		expect(await creditsOf(bId)).toBe(2000);
		expect(await creditsOf(authorId)).toBe(START - 2000 - after.feeCents);
	});
});

describe("what the player sees", () => {
	test("the game names each bonus and whether it is done", async () => {
		const { pc } = await liveJob();
		const offer = await contractOfferDetail(String(pc.contractId));
		expect(offer?.rewards.map((r) => r.label)).toEqual([
			"20 Credits",
			"Bonus: 5 Credits",
			"Bonus: 3 Credits",
		]);
		const runId = await finish(B, pc.contractId, [KILLS, HEALING]);
		expect((await held(B)).tasks.map((t) => t.name.slice(0, 8))).toEqual([
			"1. Kills",
			"2. Bonus",
			"3. Bonus",
		]);
		expect(await rewardLabels(B)).toEqual([
			"20 Credits",
			"Bonus not done: 5 Credits",
			"Bonus done: 3 Credits",
		]);
		const tasks = await tasksOf({
			runId: (await ContractRunModel.findById(runId).lean())?._id as Id,
		});
		const rules = await taskRules(tasks);
		expect(tasks.map((t) => hubTaskOf(t, rules).bonusCents)).toEqual([
			undefined,
			500,
			300,
		]);
	});
});

describe("a contract from before", () => {
	/** As it was saved then: no `bonusCents` on the contract or its tasks. */
	async function oldJob() {
		const job = await liveJob({ tasks: OLD_STEPS });
		await PlayerContractModel.collection.updateOne(
			{ _id: job.pc._id },
			{ $unset: { bonusCents: "" } }
		);
		return job;
	}

	test("costs and pays the reward alone, and its bonus stops with the last needed task", async () => {
		const { authorId, bId, contract, pc } = await oldJob();
		expect(contract.tasks.some((t) => t.bonusCents !== undefined)).toBe(false);
		expect(await creditsOf(authorId)).toBe(START - 6600);
		const runId = await finish(B, pc.contractId, [KILLS]);
		expect(await rewardLabels(B)).toEqual(["20 Credits"]);
		await count(B, [DAMAGE, 2000]);
		await sim.flush();
		const { tasks } = await held(B);
		expect(tasks.map((t) => t.progress)).toEqual([10, 0, 0]);
		expect(tasks.some((t) => t.bonusCents !== undefined)).toBe(false);
		await emit("contracts.turnIn", B, { runId });
		expect(await creditsOf(bId)).toBe(2000);
		const after = await expectBalanced(pc._id);
		expect(after.escrowCents).toBe(4000);
	});

	test("a finished bonus pays nothing extra", async () => {
		const { cId, pc } = await oldJob();
		const runId = await finish(C, pc.contractId, [KILLS, DAMAGE, HEALING]);
		await emit("contracts.turnIn", C, { runId });
		expect(await creditsOf(cId)).toBe(2000);
		await expectBalanced(pc._id);
	});
});
