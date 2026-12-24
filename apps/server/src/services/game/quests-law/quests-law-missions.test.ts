// Team missions: completion, rejected runs, counters and the pool.
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";
import {
	ContractRunModel,
	GameMissionRunModel,
	GameMissionTallyModel,
	InventoryItemModel,
} from "@hype/db";
import { MissionPoolResponseSchema } from "@hype/game-contract";

import type { App } from "../../../app";
import { clearGameDb, setupGameTests } from "../testing/setup";
import { createSimServer, type SimServer } from "../testing/sim";
import {
	joined,
	missionDefs,
	profileOf,
	run,
	storeItem,
} from "./quests-law.fixtures";

const A = "76561198000004321";
const B = "76561198000000001";
const PLAYERS = [
	A,
	B,
	"76561198000000002",
	"76561198000000003",
	"76561198000000004",
	"76561198000000005",
];

let app: App;

beforeAll(async () => {
	app = await setupGameTests([
		"BattlepassProgress",
		"BattlepassReward",
		"Campaign",
		"Contract",
		"ContractRun",
		"LawModule",
		"PlayerQuest",
		"Quest",
		"QuestReport",
	]);
}, 120_000);

beforeEach(async () => {
	await clearGameDb();
});

/** `joined`, with the sessions started `seconds` ago (missions count heads at their start). */
async function joinedSince(
	sim: SimServer,
	seconds: number,
	...steamIds: string[]
) {
	const at = sim.now() - seconds;
	for (const id of steamIds) {
		sim.connect(id, undefined, at);
	}
	await sim.heartbeat();
	await sim.flush();
}

describe("missions", () => {
	test("missions.complete rewards each present winner once (duplicate + concurrent)", async () => {
		await missionDefs();
		await storeItem({ name: "Crate Key", type: "Consumable" });
		const sim = await createSimServer(app);
		await joinedSince(sim, 590, ...PLAYERS);
		const startedAt = sim.now() - 580;
		const payload = {
			missionKey: "m-1",
			mode: "single",
			objectives: ["kills", "caps"],
			startedAt,
			team: "red",
			winners: [A, B],
		};
		const before = await profileOf(A);
		const row = sim.emit("missions.complete", null, payload);
		const { responses } = await sim.flush({ concurrent: 3 });
		await sim.flush({ duplicate: true });
		const applied = responses
			.map((r) => r.body?.results.find((x) => x.id === sim.eventId(row.seq)))
			.filter((r) => r?.status === "applied");
		expect(applied).toHaveLength(1);
		const result = applied[0]?.result as {
			rewards: { itemName: string; steamId: string; xp: number }[];
		};
		expect(result.rewards.map((r) => r.steamId).sort()).toEqual([A, B].sort());
		expect(result.rewards[0]?.itemName).toBe("Crate Key");
		expect(await GameMissionRunModel.countDocuments()).toBe(1);
		const after = await profileOf(A);
		expect((after?.score ?? 0) - (before?.score ?? 0)).toBeGreaterThanOrEqual(
			3500
		);
		expect(
			await InventoryItemModel.countDocuments({ userId: after?.userId })
		).toBe(1);
		// A mission is a team contract (#1251): one history entry per winner.
		const history = await ContractRunModel.find({}).lean<
			{ steamId: string; team?: { kind: string } }[]
		>();
		expect(history.map((r) => r.steamId).sort()).toEqual([A, B].sort());
		expect(history[0]?.team?.kind).toBe("goal");

		// A second mission inside 30 min is TOO_SOON.
		const soon = await run(sim, "missions.complete", null, {
			...payload,
			missionKey: "m-2",
		});
		expect(soon?.code).toBe("TOO_SOON");
	});

	test("unknown/disabled objectives, expired runs and too few players are rejected", async () => {
		await missionDefs();
		const sim = await createSimServer(app);
		await joinedSince(sim, 120, ...PLAYERS);
		const base = {
			missionKey: "m-x",
			mode: "single",
			objectives: ["kills"],
			startedAt: sim.now() - 60,
			team: "blue",
			winners: [A],
		};
		const disabled = await run(sim, "missions.complete", null, {
			...base,
			objectives: ["off"],
		});
		expect(disabled?.code).toBe("UNKNOWN_OBJECTIVE");
		const expired = await run(sim, "missions.complete", null, {
			...base,
			startedAt: sim.now() - 5000,
		});
		expect(expired?.code).toBe("EXPIRED");
		const scoring = await run(sim, "missions.complete", null, {
			...base,
			mode: "scoring",
			objectives: ["zombies"],
		});
		expect(scoring?.code).toBe("UNKNOWN_OBJECTIVE");

		const small = await createSimServer(app);
		await joined(small, A);
		const few = await run(small, "missions.complete", null, base);
		expect(few?.code).toBe("NOT_ENOUGH_PLAYERS");
		// The head-count is taken at the mission's START (legacy): players who
		// left before it completed still count.
		const left = await createSimServer(app);
		await joinedSince(left, 120, ...PLAYERS);
		left.disconnect(PLAYERS[0] as string);
		await left.flush();
		const stillCounted = await run(left, "missions.complete", null, {
			...base,
			missionKey: "m-left",
			winners: [B],
		});
		expect(stillCounted?.status).toBe("applied");
	});

	test("mission: counters tally per player; malformed keys are ignored", async () => {
		const sim = await createSimServer(app);
		await joined(sim, A);
		sim.counter(A, "mission:m-5:red", 12);
		sim.counter(A, "mission:m-5:green", 3);
		sim.flushCounters(A);
		await sim.flush({ duplicate: true });
		const rows = await GameMissionTallyModel.find({ steamId: A }).lean();
		expect(rows).toHaveLength(1);
		expect(rows[0]?.points).toBe(12);
	});

	test("GET /missions/pool filters by category, server type and map", async () => {
		await missionDefs();
		const sim = await createSimServer(app);
		const res = await sim.request(
			"GET",
			"/missions/pool?categories=PvP&gamemode=Payload&map=pl_upward"
		);
		expect(res.status).toBe(200);
		const pool = MissionPoolResponseSchema.parse(await res.json());
		expect(pool.items.map((i) => i.key).sort()).toEqual(["caps", "kills"]);
		const other = MissionPoolResponseSchema.parse(
			await (
				await sim.request("GET", "/missions/pool?categories=Zombie&map=zs_x")
			).json()
		);
		expect(other.items.map((i) => i.key)).toEqual(["zombies"]);
		expect(other.rev).toBe(pool.rev);
		expect(
			(await sim.request("GET", "/missions/pool?map=%27%3Bdrop")).status
		).toBe(400);
	});
});
