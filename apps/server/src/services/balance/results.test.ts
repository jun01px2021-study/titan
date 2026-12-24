// bun test apps/server/src/services/balance/results.test.ts
// MvM runs on each version of a weapon list (#1845): the versions of one list
// side by side, runs counted once however many played, and only ranked ones.
import { expect, test } from "bun:test";
import { NovusMissionCompletionModel, NovusWaveModel } from "@hype/db";

import { ago, ObjectId, setupStatsDatabase } from "../stats/stats.fixtures";
import { balanceResults, middle } from "./results";

setupStatsDatabase();

const MISSION = "mvm_coaltown_advanced";
const PLAYERS = ["76561198610000001", "76561198610000002"];
const HOUR = 3_600_000;

/** A game of two players: its tries of wave 1, and the finish when it has a time. */
async function saveGame(
	versions: string[] | undefined,
	{
		extra = {},
		lost = 0,
		time,
	}: { extra?: Record<string, unknown>; lost?: number; time?: number } = {}
) {
	const row = {
		...(versions ? { listVersions: versions } : {}),
		map: "mvm_coaltown",
		popfile: MISSION,
		sessionId: new ObjectId(),
		teamSize: PLAYERS.length,
		unranked: "",
		x1000: true,
		...extra,
	};
	const tries = Array.from({ length: lost + 1 }, (_, n) => ({
		playedAt: ago(HOUR - n * 60_000),
		success: n === lost && time !== undefined,
	}));
	await NovusWaveModel.collection.insertMany(
		tries.flatMap((one) =>
			PLAYERS.map((steamId) => ({ ...row, ...one, steamId, time: 30, wave: 1 }))
		)
	);
	if (time !== undefined) {
		await NovusMissionCompletionModel.collection.insertMany(
			PLAYERS.map((steamId) => ({ ...row, completedAt: ago(0), steamId, time }))
		);
	}
}

const on = (version: number) => [`x1000:${version}`, "x1000-mvm:0"];

test("the middle of some times", () => {
	expect(middle([])).toBeNull();
	expect(middle([5])).toBe(5);
	expect(middle([30, 10, 20])).toBe(20);
	expect(middle([40, 10, 20, 30])).toBe(25);
});

test("two versions of a list side by side, newest first", async () => {
	await saveGame(on(1), { lost: 2, time: 300 });
	await saveGame(on(1), { time: 100 });
	await saveGame(on(1), { time: 120 });
	await saveGame(on(2), { time: 90.5 });
	// They gave up: no run, but their lost tries count.
	await saveGame(on(2), { lost: 1 });

	const { items } = await balanceResults("x1000");
	expect(items).toHaveLength(1);
	expect(items[0]).toMatchObject({
		extended: false,
		id: MISSION,
		map: "mvm_coaltown",
		versions: [
			{ lostTries: 2, runs: 1, seconds: 90.5, tries: 3, version: 2 },
			{ lostTries: 2, runs: 3, seconds: 120, tries: 5, version: 1 },
		],
	});
	// The other list of the same runs did not change.
	expect((await balanceResults("x1000-mvm")).items[0]?.versions).toEqual([
		{ lostTries: 4, runs: 4, seconds: 110, tries: 8, version: 0 },
	]);
	expect(await balanceResults("x10")).toEqual({ items: [] });
});

test("extended upgrades are apart; unranked and unknown runs are left out", async () => {
	await saveGame(on(2), { time: 100 });
	await saveGame(on(2), { extra: { extendedUpgrades: true }, time: 50 });
	await saveGame(on(2), { extra: { unranked: "admin" }, time: 10 });
	await saveGame(undefined, { time: 20 });
	const { items } = await balanceResults("x1000");
	expect(
		items.map(({ extended, versions }) => [extended, versions[0]?.seconds])
	).toEqual([
		[false, 100],
		[true, 50],
	]);
});
