// Team contracts (#1251): a won side quest (`sidequests.complete`) lands in
// each paid contributor's normal contract history as one rewarded
// ContractRun of the team contract `team_<kind>`; a retried completion adds
// nothing and a failed run pays and records nothing.
//
// Run: TEST_DATABASE_URL=mongodb://127.0.0.1:27017/hype_test_game_sidequests?replicaSet=rs0 \
//      bun test src/services/game/quests-law/sidequests.test.ts
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";

import {
	ContractModel,
	ContractRunModel,
	GameSideQuestRunModel,
	type mongoose,
	ProfileModel,
} from "@hype/db";
import type { EventResult } from "@hype/game-contract";

import type { App } from "../../../app";
import { clearGameDb, setupGameTests } from "../testing/setup";
import { createSimServer, type SimServer } from "../testing/sim";
import { teamContractKey } from "./team-contracts";

const A = "76561198000004321";
const B = "76561198000000001";

let app: App;

beforeAll(async () => {
	app = await setupGameTests(["Contract", "ContractRun", "GameSideQuestRun"]);
}, 120_000);

beforeEach(async () => {
	await clearGameDb();
});

type Oid = mongoose.Types.ObjectId;

interface TeamRunRow {
	category?: string;
	completedAt?: Date | null;
	contractId: Oid;
	rewardedAt?: Date | null;
	status: string;
	steamId: string;
	team?: { kind: string; runId: Oid; xp: number };
	userId: Oid;
}

const teamRuns = () => ContractRunModel.find({}).lean<TeamRunRow[]>();

interface ScoreRow {
	score?: number;
}

async function scoreOf(steamId: string): Promise<number> {
	const profile = await ProfileModel.findOne({ steamId }).lean<ScoreRow>();
	return profile?.score ?? 0;
}

async function joined(sim: SimServer, ...steamIds: string[]) {
	for (const id of steamIds) {
		sim.connect(id);
	}
	await sim.flush();
}

async function complete(
	sim: SimServer,
	payload: Record<string, unknown>,
	options: { duplicate?: boolean } = {}
): Promise<EventResult | undefined> {
	const row = sim.emit("sidequests.complete", null, {
		kind: "escort",
		startedAt: sim.now() - 120,
		team: "red",
		...payload,
	});
	const { results } = await sim.flush({ duplicate: options.duplicate });
	return results.get(sim.eventId(row.seq));
}

describe("team contracts in the contract history (#1251)", () => {
	test("a won run writes one rewarded history entry per paid contributor", async () => {
		const sim = await createSimServer(app);
		await joined(sim, A, B);
		const before = new Map([
			[A, await scoreOf(A)],
			[B, await scoreOf(B)],
		]);
		const res = await complete(sim, {
			contributors: [A, B],
			outcome: "won",
			runKey: "sq-won-1",
			xp: 100,
		});
		expect(res?.status).toBe("applied");
		const result = res?.result as {
			rewards: { steamId: string; xp: number }[];
			runId: string;
		};
		expect(result.rewards).toHaveLength(2);

		const contract = await ContractModel.findOne({
			legacyId: teamContractKey("escort"),
		}).lean<{ _id: Oid; enabled: boolean; kind: string; name: string }>();
		expect(contract?.kind).toBe("team");
		expect(contract?.enabled).toBe(false);
		expect(contract?.name.length).toBeGreaterThan(0);

		const runs = await teamRuns();
		expect(runs.map((r) => r.steamId).sort()).toEqual([A, B].sort());
		const after = new Map(
			await Promise.all(
				runs.map(async (r) => [r.steamId, await scoreOf(r.steamId)] as const)
			)
		);
		for (const r of runs) {
			const paid = result.rewards.find((p) => p.steamId === r.steamId);
			expect(r.status).toBe("rewarded");
			expect(r.category).toBe("team");
			expect(r.completedAt).toBeInstanceOf(Date);
			expect(r.rewardedAt).toBeInstanceOf(Date);
			expect(String(r.contractId)).toBe(String(contract?._id));
			expect(r.team?.kind).toBe("escort");
			expect(String(r.team?.runId)).toBe(result.runId);
			// The XP the reward kernel actually paid, not a second grant.
			expect(r.team?.xp).toBe(paid?.xp ?? -1);
			expect(r.team?.xp ?? 0).toBeGreaterThan(0);
			const gained = (after.get(r.steamId) ?? 0) - (before.get(r.steamId) ?? 0);
			expect(gained).toBe(r.team?.xp ?? -1);
		}
	});

	test("a retried completion writes nothing more and pays nothing more", async () => {
		const sim = await createSimServer(app);
		await joined(sim, A, B);
		const first = await complete(
			sim,
			{ contributors: [A, B], outcome: "won", runKey: "sq-retry", xp: 100 },
			{ duplicate: true }
		);
		// Sent twice: the copy answered last says "duplicate".
		expect(["applied", "duplicate"]).toContain(first?.status ?? "");
		const scores = [await scoreOf(A), await scoreOf(B)];
		expect(await ContractRunModel.countDocuments({})).toBe(2);

		const again = await complete(sim, {
			contributors: [A, B],
			outcome: "won",
			runKey: "sq-retry",
			xp: 100,
		});
		expect(again?.status).toBe("rejected");
		expect(again?.code).toBe("DUPLICATE");
		expect(await ContractRunModel.countDocuments({})).toBe(2);
		expect(await ContractModel.countDocuments({})).toBe(1);
		expect([await scoreOf(A), await scoreOf(B)]).toEqual(scores);
	});

	test("a giant killed in a second is paid, a win sent with its start is not", async () => {
		const sim = await createSimServer(app);
		await joined(sim, A);
		const quick = await complete(sim, {
			contributors: [A],
			kind: "giant",
			outcome: "won",
			runKey: "sq-quick",
			startedAt: sim.now() - 1,
			xp: 100,
		});
		expect(quick?.status).toBe("applied");
		expect(await ContractRunModel.countDocuments({})).toBe(1);

		const instant = await complete(sim, {
			contributors: [A],
			kind: "giant",
			outcome: "won",
			runKey: "sq-instant",
			startedAt: sim.now(),
			xp: 100,
		});
		expect(instant?.status).toBe("rejected");
		expect(instant?.code).toBe("EXPIRED");
		expect(await ContractRunModel.countDocuments({})).toBe(1);
	});

	test("a failed run pays nothing and adds nothing to the history", async () => {
		const sim = await createSimServer(app);
		await joined(sim, A, B);
		const scores = [await scoreOf(A), await scoreOf(B)];
		const res = await complete(sim, {
			contributors: [A, B],
			outcome: "failed",
			runKey: "sq-lost",
			team: "both",
			xp: 0,
		});
		expect(res?.status).toBe("applied");
		const result = res?.result as { rewards: unknown[] } | undefined;
		expect(result?.rewards).toHaveLength(0);
		expect(await ContractRunModel.countDocuments({})).toBe(0);
		expect([await scoreOf(A), await scoreOf(B)]).toEqual(scores);
		const run = await GameSideQuestRunModel.findOne({
			runKey: "sq-lost",
		}).lean<{ outcome?: string; paid?: string[] }>();
		expect(run?.outcome).toBe("failed");
		expect(run?.paid ?? []).toHaveLength(0);
	});
});
