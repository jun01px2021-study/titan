// Economy domain suite: economy.breakthrough (#150), XP for streaks in one
// life or one session: what each pays, once per event, the daily limits and
// the session rules. Idle servers are in core/idle-server.test.ts. Shared
// harness in economy.fixtures.ts.
import { describe, expect, test } from "bun:test";
import { GamePresenceModel } from "@hype/db";
import {
	BREAKTHROUGH_IDS,
	BREAKTHROUGHS,
	type BreakthroughId,
} from "@hype/game-contract";
import type { SimServer } from "../testing/sim";
import {
	A,
	B,
	joined,
	profileOf,
	resultOf,
	setupEconomyTests,
	simServer,
} from "./economy.fixtures";

setupEconomyTests();

const LIFE_STREAKS = BREAKTHROUGHS.filter(({ id }) => id !== "lastSurvivor");

function rule(id: BreakthroughId) {
	const found = BREAKTHROUGHS.find((known) => known.id === id);
	if (!found) {
		throw new Error(`No breakthrough ${id}`);
	}
	return found;
}

const reach = (sim: SimServer, steamId: string, id: string) =>
	sim.emit("economy.breakthrough", steamId, { id });

const scoreOf = async (steamId: string) =>
	(await profileOf(steamId))?.score ?? 0;

/** A server the player joined that many seconds ago. */
async function onServerFor(seconds: number) {
	const sim = await simServer();
	await joined(sim, A);
	await GamePresenceModel.updateOne(
		{ steamId: A },
		{ $set: { startedAt: new Date((sim.now() - seconds) * 1000) } }
	);
	return sim;
}

describe("the table", () => {
	test("has each breakthrough once, with the numbers of the issue", () => {
		expect(BREAKTHROUGHS.map(({ id }) => id)).toEqual([...BREAKTHROUGH_IDS]);
		expect(rule("lastSurvivor")).toMatchObject({ goal: 1800, xp: 3000 });
		expect(rule("galacticDestroyer")).toMatchObject({ goal: 10, xp: 2000 });
	});

	test("reaches the game in the boosts section", async () => {
		const sim = await simServer();
		const res = await sim.request("GET", "/bootstrap");
		const { flat } = (await res.json()) as { flat: Record<string, string> };
		for (const [i, known] of BREAKTHROUGHS.entries()) {
			const path = `boosts.breakthroughs.${i}`;
			expect(flat[`${path}.id`]).toBe(known.id);
			expect(flat[`${path}.goal`]).toBe(String(known.goal));
			expect(flat[`${path}.mvmGoal`]).toBe(String(known.mvmGoal));
		}
	});
});

describe("economy.breakthrough", () => {
	test("pays its XP without boosts and tells the player", async () => {
		const sim = await simServer();
		await joined(sim, A);
		const rows = LIFE_STREAKS.map((known) => ({
			known,
			row: reach(sim, A, known.id),
		}));
		const { responses, results } = await sim.flush();
		for (const { known, row } of rows) {
			expect(results.get(sim.eventId(row.seq))).toMatchObject({
				result: { id: known.id, xp: known.xp },
				status: "applied",
			});
		}
		const notices = responses
			.flatMap((r) => r.body?.notices ?? [])
			.filter((n) => n.kind === "economy.breakthrough");
		expect(notices.map((n) => n.data)).toEqual(
			LIFE_STREAKS.map(({ id, name, xp }) => ({ id, name, xp }))
		);
		expect(await scoreOf(A)).toBe(
			LIFE_STREAKS.reduce((sum, { xp }) => sum + xp, 0)
		);
	});

	test("concurrent and repeated deliveries pay once", async () => {
		const sim = await simServer();
		await joined(sim, A);
		const row = reach(sim, A, "galacticDestroyer");
		const { responses } = await sim.flush({ concurrent: 4 });
		expect(
			resultOf(sim, responses, row.seq).filter((r) => r?.status === "applied")
		).toHaveLength(1);
		await sim.drain();
		const replay = await sim.postBatch(sim.batchBody([row]));
		expect(replay.body?.results[0]?.status).toBe("duplicate");
		expect(await scoreOf(A)).toBe(rule("galacticDestroyer").xp);
	});

	test("the daily limit is per breakthrough and per player", async () => {
		const sim = await simServer();
		await joined(sim, A, B);
		const { perDay, xp } = rule("mastermind");
		const rows = Array.from({ length: perDay + 1 }, () =>
			reach(sim, A, "mastermind")
		);
		const other = reach(sim, A, "phantomSiege");
		const mate = reach(sim, B, "mastermind");
		const { results } = await sim.flush();
		const answers = rows.map((row) => results.get(sim.eventId(row.seq)));
		expect(answers.slice(0, perDay).map((r) => r?.status)).toEqual(
			new Array(perDay).fill("applied")
		);
		expect(answers.at(-1)).toMatchObject({
			code: "BREAKTHROUGH_CAP",
			status: "rejected",
		});
		expect(results.get(sim.eventId(other.seq))?.status).toBe("applied");
		expect(results.get(sim.eventId(mate.seq))?.status).toBe("applied");
		expect(await scoreOf(A)).toBe(perDay * xp + rule("phantomSiege").xp);
		expect(await scoreOf(B)).toBe(xp);
	});

	test("an unknown breakthrough pays nothing", async () => {
		const sim = await simServer();
		await joined(sim, A);
		const row = reach(sim, A, "nope");
		const { results } = await sim.flush();
		expect(results.get(sim.eventId(row.seq))?.status).toBe("rejected");
		expect(await scoreOf(A)).toBe(0);
	});

	test("dev servers pay nothing", async () => {
		const sim = await simServer({ devSteamIds: [A], trust: "dev" });
		await joined(sim, A);
		const row = reach(sim, A, "galacticDestroyer");
		const { results } = await sim.flush();
		expect(results.get(sim.eventId(row.seq))?.status).toBe("rejected");
		expect(await scoreOf(A)).toBe(0);
	});
});

describe("Last Survivor", () => {
	const { goal, xp } = rule("lastSurvivor");

	test("needs a session that long", async () => {
		const sim = await onServerFor(goal / 2);
		const row = reach(sim, A, "lastSurvivor");
		const { results } = await sim.flush();
		expect(results.get(sim.eventId(row.seq))).toMatchObject({
			code: "SESSION_TOO_SHORT",
			status: "rejected",
		});
		expect(await scoreOf(A)).toBe(0);
	});

	test("pays once per session", async () => {
		const sim = await onServerFor(goal + 5);
		const first = reach(sim, A, "lastSurvivor");
		const second = reach(sim, A, "lastSurvivor");
		const { results } = await sim.flush();
		expect(results.get(sim.eventId(first.seq))).toMatchObject({
			result: { id: "lastSurvivor", xp },
			status: "applied",
		});
		expect(results.get(sim.eventId(second.seq))).toMatchObject({
			code: "BREAKTHROUGH_DONE",
			status: "rejected",
		});
		expect(await scoreOf(A)).toBe(xp);
	});
});
