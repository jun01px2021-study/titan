// The lists a contract designer picks from (maps, game modes, servers), read
// from what the servers themselves send: a real heartbeat through the Game API.
import {
	beforeAll,
	beforeEach,
	describe,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";

import {
	GameServerModel,
	mongoose,
	ServerLiveModel,
	ServerStatModel,
} from "@hype/db";

import type { App } from "../../app";
import { clearGameDb, setupGameTests } from "../game/testing/setup";
import { createSimServer, type SimServer } from "../game/testing/sim";
import {
	clearCatalogCache,
	knownGamemodes,
	knownMaps,
	knownServers,
} from "./catalog";

setDefaultTimeout(60_000);

const DAY = 86_400_000;

let app: App;

beforeAll(async () => {
	app = await setupGameTests(["GameServer", "ServerLive", "ServerStat"]);
}, 120_000);

beforeEach(async () => {
	await clearGameDb();
	await Promise.all([
		ServerLiveModel.deleteMany({}),
		ServerStatModel.deleteMany({}),
	]);
	clearCatalogCache();
});

async function beat(sim: SimServer, hostname: string, map: string) {
	const res = await sim.request("POST", "/heartbeat", {
		hostname,
		map,
		playerList: [],
		players: 0,
		slots: 24,
	});
	expect(res.status).toBe(200);
}

const idOf = (sim: SimServer) => new mongoose.Types.ObjectId(sim.serverId);

describe("what the contract designer offers", () => {
	test("the server, its mode and its map come from its heartbeat", async () => {
		const sim = await createSimServer(app);
		expect(await knownServers()).toEqual([]);
		clearCatalogCache();

		await beat(sim, "TITAN.TF | MvM | HK", "mvm_coaltown");
		expect(await knownServers()).toEqual([
			{ id: sim.serverId, name: "TITAN.TF | MvM | HK", trust: "official" },
		]);
		expect(await knownGamemodes()).toEqual(["MvM"]);
		expect(await knownMaps()).toContain("mvm_coaltown");
	});

	test("maps of the last 7 days stay in the list, older ones do not", async () => {
		const sim = await createSimServer(app);
		await beat(sim, "TITAN.TF | MvM | HK", "mvm_coaltown");
		const sample = (map: string, daysAgo: number) => ({
			date: new Date(Date.now() - daysAgo * DAY),
			ip: "10.9.9.9:27015",
			map,
			serverId: idOf(sim),
		});
		await ServerStatModel.insertMany([
			sample("mvm_decoy", 2),
			sample("mvm_bigrock", 9),
		]);
		clearCatalogCache();

		const maps = await knownMaps();
		expect(maps).toContain("mvm_coaltown");
		expect(maps).toContain("mvm_decoy");
		expect(maps).not.toContain("mvm_bigrock");
	});

	test("a server that is down keeps its place for 7 days, a disabled one has none", async () => {
		const down = await createSimServer(app);
		const gone = await createSimServer(app);
		const off = await createSimServer(app);
		await beat(down, "TITAN.TF | MvM | HK", "mvm_coaltown");
		await beat(gone, "TITAN.TF | Deathrun", "dr_bank");
		await beat(off, "TITAN.TF | Jailbreak", "jb_minecraft");
		const silentFor = (sim: SimServer, days: number) => {
			const at = new Date(Date.now() - days * DAY);
			return ServerLiveModel.updateOne(
				{ serverId: idOf(sim) },
				{ $set: { lastSeenAt: at, online: false, "plugin.at": at } }
			);
		};
		await silentFor(down, 1);
		await silentFor(gone, 8);
		await GameServerModel.updateOne(
			{ _id: idOf(off) },
			{ $set: { enabled: false } }
		);
		clearCatalogCache();

		expect((await knownServers()).map((s) => s.id)).toEqual([down.serverId]);
		expect(await knownGamemodes()).toEqual(["MvM"]);
	});
});
