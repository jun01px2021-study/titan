// What staff see of a map (titantf/titan#690): whether it has a mission, which
// MvM maps went out without a navigation mesh, and which pools have it.
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
} from "bun:test";
import {
	flaggedMaps,
	type MapPoolCatalog,
	type MapPoolUsageList,
} from "@hype/contracts/staff-map-pools";

import {
	buildApp,
	connect,
	db,
	disconnect,
	freshData,
	PLAYER_ID,
	send,
} from "./maps-commands.testing";

const { recordMissionLoad } = await import(
	"../../../services/servers/mission-pools/game-read"
);
const {
	GameServerModel,
	MapAddModel,
	MapPoolModel,
	MapPoolServerModel,
	mongoose,
	ServerMissionModel,
	ServerTemplateModel,
} = db;
const mod = buildApp("mod");

beforeAll(connect, 60_000);
beforeEach(freshData);
afterAll(disconnect);

async function readCatalog(): Promise<MapPoolCatalog> {
	const res = await send(mod, "GET", "/admin/map-pools/catalog");
	expect(res.status).toBe(200);
	return (await res.json()) as MapPoolCatalog;
}

/** A server that played `map` and said whether it has a nav file. */
async function played(serverId: string, map: string, nav: boolean) {
	await recordMissionLoad(new mongoose.Types.ObjectId(serverId), {
		hash: null,
		installedOff: 0,
		map,
		missing: [],
		missingCount: 0,
		nav,
		offered: 0,
		playable: 1,
		rafmod: true,
	});
}

/** A map staff uploaded, with these kinds of files. */
const uploaded = (
	map: string,
	kinds: ("bsp" | "nav" | "pop")[],
	{
		source = "upload",
		state = "done",
	}: { source?: "upload" | "workshop"; state?: "done" | "failed" } = {}
) =>
	MapAddModel.create({
		actor: { id: String(PLAYER_ID), name: "Staff" },
		files: kinds.map((kind) => ({ kind, name: `${map}.${kind}`, size: 1 })),
		map,
		source,
		steps: { store: { state } },
	});

describe("what maps lack", () => {
	test("a map has a mission once one is on the global list", async () => {
		const before = await readCatalog();
		expect(before.missionCounts.mvm_alps).toBeGreaterThan(1);
		expect(before.missionCounts.mvm_brand_new).toBeUndefined();
		await ServerMissionModel.create({
			bytes: 5,
			label: "First",
			makerId: PLAYER_ID,
			map: "mvm_Brand_New",
			name: "mvm_brand_new_adv_first",
			needsRafmod: false,
			popfile: "pop\n\n",
			sha256: "a".repeat(64),
			source: "upload",
			tier: "advanced",
			waves: 1,
		});
		expect((await readCatalog()).missionCounts.mvm_brand_new).toBe(1);
	});

	test("the word of a server on the nav file, until it finds one", async () => {
		const { _id } = await GameServerModel.create({
			address: "203.0.113.7:27015",
			region: "SEA",
		});
		await played(String(_id), "mvm_Alps", false);
		const catalog = await readCatalog();
		expect(catalog.noNav).toEqual(["mvm_alps"]);
		expect(
			flaggedMaps(catalog, [{ group: "", map: "mvm_alps", offMissions: [] }])
		).toEqual([{ flags: ["nav"], map: "mvm_alps" }]);
		await played(String(_id), "mvm_alps", true);
		expect((await readCatalog()).noNav).toEqual([]);
	});

	test("uploads of MvM maps without a nav file", async () => {
		await uploaded("mvm_bare", ["bsp", "pop"]);
		await uploaded("mvm_whole", ["bsp", "nav"]);
		// Uploaded again, this time with its mesh.
		await uploaded("mvm_fixed", ["bsp"]);
		await uploaded("MVM_Fixed", ["bsp", "nav"]);
		// Not on FastDL, not MvM, or from the Workshop: nothing to say.
		await uploaded("mvm_refused", ["bsp"], { state: "failed" });
		await uploaded("cp_bare", ["bsp"]);
		await uploaded("mvm_shop", ["bsp"], { source: "workshop" });
		expect((await readCatalog()).noNav).toEqual(["mvm_bare"]);
	});
});

describe("where a map is played", () => {
	const addServer = async (address: string, enabled = true) =>
		(await GameServerModel.create({ address, enabled, region: "SEA" }))._id;

	test("every pool with its maps, and the servers that play it", async () => {
		const maps = [{ map: "mvm_Alps" }, { group: "B", map: "mvm_alps" }];
		const own = await MapPoolModel.create({ maps, name: "own" });
		const wins = await MapPoolModel.create({
			maps: [{ map: "cp_dustbowl" }],
			name: "From template",
		});
		const plain = await addServer("203.0.113.7:27015");
		const onTemplate = await addServer("203.0.113.8:27015");
		const switchedOff = await addServer("203.0.113.9:27015", false);
		await MapPoolServerModel.create(
			[plain, onTemplate, switchedOff].map((serverId) => ({
				poolId: own._id,
				serverId,
			}))
		);
		// The pool of a template wins over the server's own.
		await ServerTemplateModel.create({
			name: "MvM",
			poolId: wins._id,
			serverIds: [onTemplate],
		});
		const res = await send(mod, "GET", "/admin/map-pools/usage");
		expect(res.status).toBe(200);
		expect(((await res.json()) as MapPoolUsageList).items).toEqual([
			{
				id: String(wins._id),
				maps: ["cp_dustbowl"],
				name: "From template",
				servers: 1,
			},
			{ id: String(own._id), maps: ["mvm_alps"], name: "own", servers: 1 },
		]);
	});

	test("is for staff only", async () => {
		const res = await send(buildApp("user"), "GET", "/admin/map-pools/usage");
		expect(res.status).toBe(403);
	});
});
