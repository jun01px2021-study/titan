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
	MapEntryModel,
	MapPoolModel,
	MapPoolServerModel,
	mongoose,
	NewMapModel,
	ServerMissionModel,
	ServerTemplateModel,
} = db;
const { clearCache } = await import("../../../services/stats/cache");
const mod = buildApp("mod");

beforeAll(connect, 60_000);
beforeEach(async () => {
	// The rotations and pictures of the test before.
	clearCache();
	await freshData();
});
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
		size = 1,
		source = "upload",
		state = "done",
	}: {
		size?: number;
		source?: "upload" | "workshop";
		state?: "done" | "failed";
	} = {}
) =>
	MapAddModel.create({
		actor: { id: String(PLAYER_ID), name: "Staff" },
		files: kinds.map((kind) => ({ kind, name: `${map}.${kind}`, size })),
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

describe("maps in rotation without a picture", () => {
	test("each once, and only what a listed server plays", async () => {
		const pool = await MapPoolModel.create({
			maps: [
				{ map: "zom_Grey" },
				{ group: "B", map: "zom_grey" },
				{ map: "cp_seen" },
				{ map: "cp_off", off: true },
			],
			name: "on",
		});
		const draft = await MapPoolModel.create({
			maps: [{ map: "cp_draft" }],
			name: "draft",
		});
		await NewMapModel.create({
			map: "cp_Seen",
			thumbnailUrl: "https://x.example/seen.png",
		});
		const { _id } = await GameServerModel.create({
			address: "203.0.113.7:27015",
			region: "SEA",
		});
		// Staff gave it the draft; it still plays the pool it read last.
		await MapPoolServerModel.create({
			poolId: draft._id,
			readPoolId: pool._id,
			serverId: _id,
		});
		const { noPicture } = await readCatalog();
		expect(noPicture.map((map) => map.toLowerCase())).toEqual(["zom_grey"]);
	});
});

describe("size and game mode", () => {
	test("the size of the last .bsp that reached FastDL, and of no other", async () => {
		await uploaded("koth_New", ["bsp"], { size: 100 });
		await uploaded("koth_new", ["bsp", "nav"], { size: 250 });
		await uploaded("koth_new", ["bsp"], { size: 900, state: "failed" });
		await uploaded("cp_shop", ["bsp"], { size: 70, source: "workshop" });
		expect((await readCatalog()).sizes).toEqual({ cp_shop: 70, koth_new: 250 });
	});

	test("the game mode staff set for a map", async () => {
		await MapEntryModel.create([
			{ modeOverride: "jump", name: "cp_climb" },
			{ name: "cp_plain" },
		]);
		expect((await readCatalog()).modes).toEqual({ cp_climb: "jump" });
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
