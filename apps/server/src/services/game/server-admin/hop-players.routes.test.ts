// GET /servers/hop/:id/players through the real app with simulated servers:
// the people on one listed server for the "Join this server?" screen (#1978).
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";

import { GameServerModel, mongoose, ProfileModel } from "@hype/db";
import { HopPlayersResponse } from "@hype/game-contract";

import type { App } from "../../../app";
import { xpForLevel } from "../../core/level";
import { seedLive } from "../../servers/live-state/testing";
import { clearCache } from "../../stats/cache";
import { clearGameDb, setupGameTests } from "../testing/setup";
import { createSimServer, type SimServer } from "../testing/sim";
import { HOP_PLAYERS_CACHE } from "./hop-players";
import { getJson } from "./testing";

let app: App;

beforeAll(async () => {
	app = await setupGameTests();
}, 120_000);

beforeEach(async () => {
	await clearGameDb();
	clearCache(HOP_PLAYERS_CACHE);
});

const steamIdOf = (n: number) => String(76_561_198_000_000_400n + BigInt(n));

async function account(n: number, name: string, level: number) {
	await ProfileModel.create({
		name,
		score: xpForLevel(level),
		steamId: steamIdOf(n),
		userId: new mongoose.Types.ObjectId(),
	});
}

/** Live state of `sim`'s server with these people (numbers of `account`) on it. */
const live = (
	sim: SimServer,
	people: { afk?: boolean; n: number }[],
	bots = 0,
	at = new Date()
) =>
	seedLive(
		new mongoose.Types.ObjectId(sim.serverId),
		{
			bots,
			hostname: "Titan.TF | Test",
			map: "pl_upward",
			playerList: people.map(({ afk, n }) => ({
				...(afk ? { afk } : {}),
				class: 1,
				sessionTime: 60,
				steamId: steamIdOf(n),
				team: 2,
			})),
			players: people.length,
			slots: 24,
		},
		at
	);

const ask = (sim: SimServer, id: string) =>
	getJson<HopPlayersResponse>(sim, `/servers/hop/${id}/players`);

describe("GET /servers/hop/:id/players", () => {
	test("needs a server token and a server id", async () => {
		const sim = await createSimServer(app);
		const none = await app.request(
			`/api/game/v1/servers/hop/${sim.serverId}/players`
		);
		expect(none.status).toBe(401);
		expect((await ask(sim, "nope")).status).toBe(400);
	});

	test("names, levels and Away marks, highest level first", async () => {
		const here = await createSimServer(app);
		const there = await createSimServer(app);
		await account(1, "Low", 3);
		await account(2, "Top", 120);
		await account(3, "Beta", 40);
		await account(4, "Alpha", 40);
		await live(there, [{ n: 1 }, { n: 2 }, { afk: true, n: 3 }, { n: 4 }], 2);
		const res = await ask(here, there.serverId);
		expect(res.status).toBe(200);
		expect(HopPlayersResponse.parse(res.body)).toEqual({
			bots: 2,
			id: there.serverId,
			people: [
				{ away: false, level: 120, name: "Top" },
				{ away: false, level: 40, name: "Alpha" },
				{ away: true, level: 40, name: "Beta" },
				{ away: false, level: 3, name: "Low" },
			],
			players: 4,
		});
	});

	test("a player the website does not list is only counted", async () => {
		const sim = await createSimServer(app);
		await account(1, "Known", 10);
		await live(sim, [{ n: 1 }, { n: 2 }]);
		const { body } = await ask(sim, sim.serverId);
		expect(body.players).toBe(2);
		expect(body.people.map((p) => p.name)).toEqual(["Known"]);
	});

	test("an empty server and one with bots only name nobody", async () => {
		const sim = await createSimServer(app);
		const bots = await createSimServer(app);
		await live(sim, []);
		await live(bots, [], 6);
		expect((await ask(sim, sim.serverId)).body).toEqual({
			bots: 0,
			id: sim.serverId,
			people: [],
			players: 0,
		});
		expect((await ask(sim, bots.serverId)).body).toMatchObject({
			bots: 6,
			people: [],
			players: 0,
		});
	});

	test("the answer is reused for a few seconds", async () => {
		const sim = await createSimServer(app);
		await account(1, "First", 10);
		await account(2, "Second", 20);
		await live(sim, [{ n: 1 }], 0, new Date(Date.now() - 5000));
		await ask(sim, sim.serverId);
		await live(sim, [{ n: 1 }, { n: 2 }]);
		expect((await ask(sim, sim.serverId)).body.people).toHaveLength(1);
		clearCache(HOP_PLAYERS_CACHE);
		expect((await ask(sim, sim.serverId)).body.people).toHaveLength(2);
	});

	test("a hidden, an unknown and an offline server answer 404", async () => {
		const sim = await createSimServer(app);
		const hidden = await createSimServer(app);
		const stale = await createSimServer(app);
		await live(hidden, []);
		await GameServerModel.updateOne(
			{ _id: hidden.serverId },
			{ $set: { enabled: false } }
		);
		await live(stale, [], 0, new Date(Date.now() - 3_600_000));
		const unknown = String(new mongoose.Types.ObjectId());
		const answers = await Promise.all(
			[hidden.serverId, stale.serverId, unknown].map((id) =>
				getJson<{ error: { code: string } }>(sim, `/servers/hop/${id}/players`)
			)
		);
		for (const res of answers) {
			expect(res.status).toBe(404);
			expect(res.body.error.code).toBe("SERVER_NOT_FOUND");
		}
	});
});
