// `items.loadout.count` (#1911): what the parts of a Strange loadout weapon count.
//
// Run: bun test src/services/game/items/loadout-counts.test.ts (test env, see BRIEF)
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";

import { ROBOTS_DESTROYED } from "@hype/contracts/strange-parts";
import { Tf2LoadoutKillsModel } from "@hype/db";

import type { App } from "../../../app";
import { clearGameDb, setupGameTests } from "../testing/setup";
import { createSimServer, type SimServer } from "../testing/sim";

const A = "76561198000004323";
const ROCKET_LAUNCHER = 205;
const SHOVEL = 196;

let app: App;

beforeAll(async () => {
	app = await setupGameTests(["Tf2LoadoutKills"]);
}, 120_000);

beforeEach(async () => {
	await clearGameDb();
	await Tf2LoadoutKillsModel.deleteMany({});
});

async function connected(tags: string[] = []): Promise<SimServer> {
	const sim = await createSimServer(app, { tags });
	sim.connect(A);
	await sim.flush();
	return sim;
}

const robots = (add: number, defindex = ROCKET_LAUNCHER) => ({
	add,
	defindex,
	type: ROBOTS_DESTROYED,
});

async function send(
	sim: SimServer,
	counts: { add: number; defindex: number; type: number }[],
	options: { duplicate?: boolean } = {}
) {
	const row = sim.emit("items.loadout.count", A, { counts });
	const { results } = await sim.flush(options);
	return results.get(sim.eventId(row.seq));
}

/** Robots per weapon as saved. */
const saved = async () =>
	(await Tf2LoadoutKillsModel.find().sort({ defindex: 1 }).lean()).map(
		({ counts, defindex, kills }) => ({ counts, defindex, kills })
	);

describe("items.loadout.count", () => {
	test("adds the totals up per weapon, apart from its kills", async () => {
		const sim = await connected();
		const first = await send(sim, [robots(35), robots(2, SHOVEL)]);
		expect(first).toMatchObject({ result: { counted: 37 }, status: "applied" });
		await send(sim, [robots(1000)]);
		expect(await saved()).toEqual([
			{ counts: { "39": 2 }, defindex: SHOVEL, kills: 0 },
			{ counts: { "39": 1035 }, defindex: ROCKET_LAUNCHER, kills: 0 },
		]);
	});

	test("each part has its own count on the weapon", async () => {
		const sim = await connected();
		const DAMAGE = 82;
		await send(sim, [robots(3), { ...robots(4200), type: DAMAGE }]);
		await send(sim, [{ ...robots(300), type: DAMAGE }]);
		expect(await saved()).toEqual([
			{ counts: { "39": 3, "82": 4500 }, defindex: ROCKET_LAUNCHER, kills: 0 },
		]);
	});

	test("a Sapper and a hat have counts of their own", async () => {
		const sim = await connected();
		const [SAPPER, HAT] = [736, 378];
		await send(sim, [
			{ add: 2, defindex: SAPPER, type: 24 },
			{ add: 150, defindex: HAT, type: 64 },
		]);
		expect(await saved()).toEqual([
			{ counts: { "64": 150 }, defindex: HAT, kills: 0 },
			{ counts: { "24": 2 }, defindex: SAPPER, kills: 0 },
		]);
	});

	test("an event that is sent twice counts once", async () => {
		const sim = await connected();
		await send(sim, [robots(35)], { duplicate: true });
		expect(await saved()).toEqual([
			{ counts: { "39": 35 }, defindex: ROCKET_LAUNCHER, kills: 0 },
		]);
	});

	test("kills on players and parts Titan does not count are left out", async () => {
		const sim = await connected();
		const answer = await send(sim, [
			{ add: 5, defindex: ROCKET_LAUNCHER, type: 1023 },
			// Heads Taken: kills under another name.
			{ add: 5, defindex: ROCKET_LAUNCHER, type: 6 },
			robots(3),
		]);
		expect(answer).toMatchObject({ result: { counted: 3 } });
		expect(await saved()).toEqual([
			{ counts: { "39": 3 }, defindex: ROCKET_LAUNCHER, kills: 0 },
		]);
		const kills = await send(sim, [
			{ add: 5, defindex: ROCKET_LAUNCHER, type: 0 },
		]);
		expect(kills?.status).toBe("rejected");
	});

	test("nothing counts on an idle server", async () => {
		const sim = await connected(["idle"]);
		expect(await send(sim, [robots(35)])).toMatchObject({
			result: { counted: 0 },
			status: "applied",
		});
		expect(await saved()).toEqual([]);
	});
});
