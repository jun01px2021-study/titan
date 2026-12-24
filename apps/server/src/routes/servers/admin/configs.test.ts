// Game modes and server configs: who may read and write them, what a save
// refuses, game modes in templates, what a server would run, versions, and the staff
// log row of every change. The rules of names and levels: packages/contracts.
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
} from "bun:test";
import type {
	ResolvedConfig,
	ServerConfig,
	ServerConfigList,
	ServerConfigVersionList,
} from "@hype/contracts/staff-server-configs";

import {
	buildApp,
	connect,
	db,
	disconnect,
	errorCode,
	freshData,
	logMessages,
	STAFF_STEAM,
	send,
} from "./maps-commands.testing";

const { GameServerModel, ServerConfigModel, ServerConfigVersionModel } = db;
const admin = buildApp("admin");
const mod = buildApp("mod");
const BASE = "/admin/configs";
const someId = String(new db.mongoose.Types.ObjectId());

beforeAll(connect, 60_000);
beforeEach(freshData);
afterAll(disconnect);

const setting = (name: string, value: string) => ({ name, value });
const plugin = (name: string, on = true) => ({ name, on });

async function createPack(name: string, body: object = { matches: ["vsh_*"] }) {
	const res = await send(admin, "POST", `${BASE}/packs`, { name, ...body });
	expect(res.status).toBe(201);
	return (await res.json()) as ServerConfig;
}

const read = async (key: string) =>
	(await (await send(mod, "GET", `${BASE}/${key}`)).json()) as ServerConfig;

const patch = (key: string, body: object) =>
	send(admin, "PATCH", `${BASE}/${key}`, body);

/** A template with these game modes, on these servers. */
async function createTemplate(
	name: string,
	packs: ServerConfig[],
	serverIds: string[] = []
) {
	const res = await send(admin, "POST", "/admin/templates", {
		name,
		packIds: packs.map((pack) => pack.key.replace("pack-", "")),
	});
	expect(res.status).toBe(201);
	const { id } = (await res.json()) as { id: string };
	const put = await send(admin, "PUT", `/admin/templates/${id}/servers`, {
		serverIds,
	});
	expect(put.status).toBe(200);
	return id;
}

const addServer = async (address: string) =>
	String((await GameServerModel.create({ address, region: "SEA" }))._id);

describe("roles", () => {
	const pack = `${BASE}/pack-${someId}`;
	const WRITES: [string, string, unknown?][] = [
		["POST", `${BASE}/packs`, { name: "VSH" }],
		["PATCH", `${BASE}/all`, { revision: 0, settings: [] }],
		["PATCH", pack, { name: "VSH", revision: 1 }],
		["DELETE", pack],
		["POST", `${BASE}/all/restore`, { revision: 2, version: 1 }],
	];
	const READS = [
		BASE,
		`${BASE}/all`,
		`${BASE}/all/versions`,
		`${BASE}/result?map=cp_a&server=${someId}`,
	];

	for (const role of ["user", "mod"]) {
		test(`${role} cannot change a config`, async () => {
			const app = buildApp(role);
			for (const [method, path, body] of WRITES) {
				// biome-ignore lint/performance/noAwaitInLoops: sequential sweep
				const res = await send(app, method, path, body);
				expect({ method, path, status: res.status }).toEqual({
					method,
					path,
					status: 403,
				});
			}
			expect(await ServerConfigModel.countDocuments({})).toBe(0);
			expect(await logMessages()).toEqual([]);
		});
	}

	test("a player cannot read them, a mod can", async () => {
		const user = buildApp("user");
		for (const path of READS) {
			// biome-ignore lint/performance/noAwaitInLoops: sequential sweep
			expect((await send(user, "GET", path)).status).toBe(403);
			expect((await send(mod, "GET", path)).status).not.toBe(403);
		}
	});
});

describe("create and edit", () => {
	test("a game mode: create, read back, and the staff log row", async () => {
		const pack = await createPack("  VSH ", {
			maps: [
				{
					map: "vsh_moon",
					plugins: [],
					settings: [setting("sv_gravity", "200")],
				},
			],
			matches: ["vsh_*"],
			plugins: [plugin("disabled\\smashbros\\000_box_engine.smx")],
			settings: [setting("mp_timelimit", "30")],
		});
		expect(pack).toMatchObject({
			kind: "pack",
			mapCount: 1,
			name: "VSH",
			plugins: [plugin("disabled/smashbros/000_box_engine")],
			revision: 1,
			settingCount: 1,
		});
		expect(await read(pack.key)).toEqual(pack);
		const [log] = await logMessages();
		expect(log).toContain(`created game mode VSH (${pack.key})`);
		expect(log).toContain(STAFF_STEAM);
	});

	test("the list has all servers, the game modes and every server", async () => {
		const id = await addServer("203.0.113.7:27015");
		const pack = await createPack("VSH");
		const list = (await (
			await send(mod, "GET", BASE)
		).json()) as ServerConfigList;
		expect(list.items.map((i) => [i.key, i.name, i.revision])).toEqual([
			["all", "All servers", 0],
			[pack.key, "VSH", 1],
			[`server-${id}`, "203.0.113.7:27015", 0],
		]);
		expect(list.servers.map((s) => s.id)).toEqual([id]);
	});

	test("the first save of a server config starts at revision 0", async () => {
		const key = `server-${await addServer("203.0.113.7:27015")}`;
		expect(await read(key)).toMatchObject({ revision: 0, settings: [] });
		const res = await patch(key, {
			revision: 0,
			settings: [setting("hostname", "titan.tf HK")],
		});
		expect(res.status).toBe(200);
		expect(await res.json()).toMatchObject({
			name: "203.0.113.7:27015",
			revision: 1,
			settings: [setting("hostname", "titan.tf HK")],
		});
		expect((await logMessages()).at(-1)).toContain(
			`edited the config of server 203.0.113.7:27015 (${key}): hostname "titan.tf HK"`
		);
		const late = await patch(key, { revision: 0, settings: [] });
		expect(late.status).toBe(409);
		expect(await errorCode(late)).toBe("CONFIG_CHANGED");
		expect((await read(key)).settingCount).toBe(1);

		// The same content again is not a new version and no "edited" row (the
		// staff audit still notes the request).
		const edits = async () =>
			(await logMessages()).filter((m) => m.includes("edited the config"));
		const before = (await edits()).length;
		const same = await patch(key, {
			revision: 1,
			settings: [setting("hostname", "titan.tf HK")],
		});
		expect(((await same.json()) as ServerConfig).revision).toBe(1);
		expect(await edits()).toHaveLength(before);
		expect(
			await ServerConfigVersionModel.countDocuments({ configKey: key })
		).toBe(1);
	});

	test("two first saves at once: one wins, the other is refused", async () => {
		const results = await Promise.all(
			["1", "2"].map((value) =>
				patch("all", { revision: 0, settings: [setting("sv_x", value)] })
			)
		);
		expect(results.map((r) => r.status).toSorted()).toEqual([200, 409]);
		expect((await read("all")).revision).toBe(1);
		expect(await ServerConfigVersionModel.countDocuments({})).toBe(1);
	});

	test("one game mode per name, whatever the case", async () => {
		await createPack("VSH");
		const other = await createPack("Deathrun", { matches: ["dr_*"] });
		const create = await send(admin, "POST", `${BASE}/packs`, { name: "vsh" });
		expect(await errorCode(create)).toBe("PACK_NAME_TAKEN");
		const rename = await patch(other.key, { name: "VSH", revision: 1 });
		expect(await errorCode(rename)).toBe("PACK_NAME_TAKEN");
	});

	test("secrets, commands and lines that end early are a 400", async () => {
		for (const body of [
			{ settings: [setting("rcon_password", "x")] },
			{ settings: [setting("sv_setsteamaccount", "x")] },
			{ settings: [setting("exec", "server")] },
			{ settings: [setting("sv_x", '1"; quit')] },
			{ settings: [setting("sv_x", "1\nquit")] },
			{ settings: [setting("sv_x", "1"), setting("SV_X", "2")] },
			{ plugins: [plugin("../../cfg/server")] },
			{ matches: ["vsh_*"] },
			{ maps: [{ map: "cp_a", plugins: [], settings: [] }] },
		]) {
			// biome-ignore lint/performance/noAwaitInLoops: sequential sweep
			const res = await patch("all", { revision: 0, ...body });
			expect({ body, status: res.status }).toEqual({ body, status: 400 });
		}
		expect(await ServerConfigModel.countDocuments({})).toBe(0);
		expect(await logMessages()).toEqual([]);
	});

	test("a config of nothing is not found", async () => {
		for (const key of [`pack-${someId}`, `server-${someId}`]) {
			// biome-ignore lint/performance/noAwaitInLoops: sequential sweep
			expect((await send(mod, "GET", `${BASE}/${key}`)).status).toBe(404);
			expect((await patch(key, { revision: 0 })).status).toBe(404);
		}
		expect((await send(mod, "GET", `${BASE}/nope`)).status).toBe(400);
	});
});

describe("game modes in templates", () => {
	test("a template has many, but not two for the same maps", async () => {
		const vsh = await createPack("VSH");
		const dr = await createPack("Deathrun", { matches: ["dr_*"] });
		const id = await createTemplate("Fun", [vsh, dr]);

		const edit = await patch(dr.key, { matches: ["VSH_*"], revision: 1 });
		expect(await errorCode(edit)).toBe("PACKS_CLASH");
		expect((await read(dr.key)).matches).toEqual(["dr_*"]);
		// In no template together: any maps are fine.
		const rival = await createPack("VSH x10");
		expect(
			(await patch(rival.key, { matches: ["vsh_*", "dr_*"], revision: 1 }))
				.status
		).toBe(200);

		const used = await send(admin, "DELETE", `${BASE}/${vsh.key}`);
		expect(await errorCode(used)).toBe("PACK_IN_USE");
		const free = await send(admin, "PATCH", `/admin/templates/${id}`, {
			packIds: [],
			revision: 1,
		});
		expect(free.status).toBe(200);
		expect((await send(admin, "DELETE", `${BASE}/${vsh.key}`)).status).toBe(
			200
		);
		expect((await logMessages()).at(-1)).toContain("deleted game mode VSH");
		expect(
			await ServerConfigVersionModel.countDocuments({ configKey: vsh.key })
		).toBe(0);
		expect((await send(admin, "DELETE", `${BASE}/all`)).status).toBe(400);
	});

	test("two saves at once cannot give a template two for the same maps", async () => {
		const vsh = await createPack("VSH");
		const dr = await createPack("Deathrun", { matches: ["dr_*"] });
		await createTemplate("Fun", [vsh, dr]);
		const results = await Promise.all(
			[vsh, dr].map((mode) =>
				patch(mode.key, { matches: ["koth_*"], revision: 1 })
			)
		);
		expect(results.map((r) => r.status).toSorted()).toEqual([200, 409]);
	});

	test("what a server runs on a map, and where it comes from", async () => {
		const one = await addServer("203.0.113.7:27015");
		await patch("all", {
			plugins: [plugin("titan-core")],
			revision: 0,
			settings: [setting("mp_timelimit", "60")],
		});
		const vsh = await createPack("VSH", {
			maps: [
				{
					map: "vsh_moon",
					plugins: [],
					settings: [setting("sv_gravity", "200")],
				},
			],
			matches: ["vsh_*"],
			plugins: [plugin("disabled/vsh")],
			settings: [setting("mp_timelimit", "30")],
		});
		const result = async (map: string) =>
			(await (
				await send(mod, "GET", `${BASE}/result?map=${map}&server=${one}`)
			).json()) as ResolvedConfig;
		// A game mode that is not in the server's template does not count.
		expect((await result("vsh_moon")).pack).toBeNull();

		await createTemplate("Fun", [vsh], [one]);
		await patch(`server-${one}`, {
			revision: 0,
			settings: [setting("mp_timelimit", "45")],
		});
		const moon = await result("vsh_moon");
		expect(moon.pack).toEqual({ key: vsh.key, name: "VSH" });
		expect(moon.settings.map((s) => [s.name, s.value, s.from])).toEqual([
			["mp_timelimit", "45", "server"],
			["sv_gravity", "200", "map"],
		]);
		expect(moon.plugins.map((p) => [p.name, p.from])).toEqual([
			["disabled/vsh", "pack"],
			["titan-core", "all"],
		]);
		expect((await result("cp_dustbowl")).plugins).toHaveLength(1);
		const bad = await send(mod, "GET", `${BASE}/result?map=../x&server=${one}`);
		expect(bad.status).toBe(400);
	});
});

describe("versions", () => {
	test("go back to an older version, as a new one", async () => {
		const pack = await createPack("VSH", {
			matches: ["vsh_*"],
			settings: [setting("sv_x", "1")],
		});
		await patch(pack.key, { revision: 1, settings: [setting("sv_x", "2")] });
		const restore = (revision: number, version: number) =>
			send(admin, "POST", `${BASE}/${pack.key}/restore`, { revision, version });
		expect(await errorCode(await restore(1, 1))).toBe("CONFIG_CHANGED");
		expect((await restore(2, 9)).status).toBe(404);

		const back = (await (await restore(2, 1)).json()) as ServerConfig;
		expect(back.revision).toBe(3);
		expect(back.settings).toEqual([setting("sv_x", "1")]);
		expect((await logMessages()).at(-1)).toContain("went back to version 1:");
		const { items } = (await (
			await send(mod, "GET", `${BASE}/${pack.key}/versions`)
		).json()) as ServerConfigVersionList;
		expect(items.map((v) => v.revision)).toEqual([3, 2, 1]);
		expect(items[2]?.change).toBe("created the game mode");
	});
});
