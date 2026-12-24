// Plugin uploads in the portal (titantf/titan#1749). An upload puts code on
// game servers, so most of this is about who and what is refused: players,
// lower staff, wrong files, bad paths, Titan's own plugins, servers outside
// the admin's own.
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
} from "bun:test";
import type {
	PluginUploadCheck,
	PluginUploadDetail,
	PluginUploadList,
	PluginUploadTargets,
} from "@hype/contracts/staff-plugin-uploads";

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

const { fakeSmx } = await import(
	"../../../services/servers/plugin-uploads/smx-fixture.testing"
);
const { READ_ONLY_STAFF_ROUTES } = await import("../../../lib/staff-audit");
const {
	GameServerModel,
	PluginUploadModel,
	RoleGrantModel,
	ServerConfigModel,
	ServerPluginsModel,
	ServerTemplateModel,
	mongoose,
} = db;

const admin = buildApp("admin");
const mod = buildApp("mod");
const player = buildApp("user");
const BASE = "/admin/plugin-uploads";
const someId = String(new mongoose.Types.ObjectId());

beforeAll(connect, 60_000);
beforeEach(freshData);
afterAll(disconnect);

type Files = Record<string, Uint8Array | string>;
interface Extra {
	keep?: string;
	seen?: { id: string; revision: number };
	targets?: Partial<PluginUploadTargets>;
}

const rocket = (version = "1.0") =>
	fakeSmx({ author: "Ana", name: "Rocket", version });
const SET = (version = "1.0"): Files => ({
	"gamedata/rocket.txt": '"Games"\n{\n}\n',
	"plugins/rocket.smx": rocket(version),
});

function formOf(files: Files, { keep, seen, targets }: Extra = {}) {
	const form = new FormData();
	for (const [name, content] of Object.entries(files)) {
		const bytes =
			typeof content === "string" ? content : new Uint8Array(content);
		form.append("files", new File([bytes], name.split("/").at(-1) ?? name));
	}
	form.set("paths", JSON.stringify(Object.keys(files)));
	form.set(
		"targets",
		JSON.stringify({ packIds: [], serverIds: [], templateIds: [], ...targets })
	);
	if (seen) {
		form.set("seen", JSON.stringify(seen));
	}
	if (keep) {
		form.set("keep", keep);
	}
	return form;
}

const post = (app: typeof admin, path: string, form: FormData) =>
	app.request(path, {
		body: form,
		headers: { "idempotency-key": crypto.randomUUID() },
		method: "POST",
	});

async function check(files: Files, extra?: Extra) {
	const res = await post(admin, `${BASE}/check`, formOf(files, extra));
	expect(res.status).toBe(200);
	return (await res.json()) as PluginUploadCheck;
}

async function save(files: Files, extra?: Extra) {
	const res = await post(admin, BASE, formOf(files, extra));
	expect(res.status).toBe(201);
	return (await res.json()) as PluginUploadDetail;
}

const seenOf = ({ id, revision }: PluginUploadDetail) => ({ id, revision });

const addServer = async (address: string, tags: string[] = []) =>
	String((await GameServerModel.create({ address, region: "SEA", tags }))._id);

describe("who may", () => {
	const WRITES: [string, string, unknown?][] = [
		[
			"PUT",
			`${BASE}/${someId}/targets`,
			{
				revision: 1,
				targets: { packIds: [], serverIds: [], templateIds: [] },
			},
		],
		["POST", `${BASE}/${someId}/return`, { revision: 1, version: 1 }],
		["POST", `${BASE}/${someId}/retry`, { serverId: someId }],
		["POST", `${BASE}/${someId}/remove`, { revision: 1 }],
		["POST", `${BASE}/${someId}/restore`, { revision: 1 }],
	];

	test("a player and a mod cannot upload, check or change anything", async () => {
		for (const app of [player, mod]) {
			for (const path of [BASE, `${BASE}/check`]) {
				// biome-ignore lint/performance/noAwaitInLoops: one request at a time, as a person sends them
				expect((await post(app, path, formOf(SET()))).status).toBe(403);
			}
			for (const [method, path, body] of WRITES) {
				// biome-ignore lint/performance/noAwaitInLoops: one request at a time, as a person sends them
				expect((await send(app, method, path, body)).status).toBe(403);
			}
		}
		expect(await PluginUploadModel.countDocuments({})).toBe(0);
		expect(await logMessages()).toEqual([]);
	});

	test("a player cannot read them, a mod can", async () => {
		const { id } = await save(SET());
		expect((await send(player, "GET", BASE)).status).toBe(403);
		expect((await send(player, "GET", `${BASE}/${id}`)).status).toBe(403);
		expect((await send(mod, "GET", BASE)).status).toBe(200);
		expect((await send(mod, "GET", `${BASE}/${id}`)).status).toBe(200);
	});

	test("an admin limited to some servers uploads only for those", async () => {
		const mine = await addServer("203.0.113.7:27015", ["mine"]);
		const other = await addServer("203.0.113.8:27015", ["other"]);
		const template = await ServerTemplateModel.create({
			name: "MvM",
			serverIds: [mine],
		});
		await RoleGrantModel.create({
			servers: ["tag:mine"],
			steamId: STAFF_STEAM,
		});
		const refused = await post(
			admin,
			BASE,
			formOf(SET(), { targets: { serverIds: [mine, other] } })
		);
		expect(refused.status).toBe(403);
		expect(await errorCode(refused)).toBe("OUTSIDE_STAFF_SCOPE");
		// A template can get other servers later.
		const shared = await post(
			admin,
			BASE,
			formOf(SET(), { targets: { templateIds: [String(template._id)] } })
		);
		expect(shared.status).toBe(403);
		expect(await PluginUploadModel.countDocuments({})).toBe(0);
		const detail = await save(SET(), { targets: { serverIds: [mine] } });
		expect(detail.servers.map(({ id }) => id)).toEqual([mine]);
	});
});

describe("what is refused", () => {
	async function refused(files: Files) {
		const res = await post(admin, BASE, formOf(files));
		expect({ files: Object.keys(files), status: res.status }).toEqual({
			files: Object.keys(files),
			status: 422,
		});
		expect(await errorCode(res)).toBe("PLUGIN_UPLOAD_REFUSED");
		expect(await PluginUploadModel.countDocuments({})).toBe(0);
	}

	test("files of a wrong type", async () => {
		await refused({ "plugins/rocket.smx": rocket(), "run.sh": "#!/bin/sh" });
		await refused({
			"extensions/evil.ext.so": "ELF",
			"plugins/rocket.smx": rocket(),
		});
		await refused({ "plugins/rocket.smx": "not a plugin" });
	});

	test("paths that leave their folder", async () => {
		for (const path of [
			"../../cfg/server.cfg",
			"configs/../../../cfg/server.cfg",
			"/etc/cron.d/x.cfg",
			"C:\\x.cfg",
			"configs\\..\\..\\x.cfg",
		]) {
			// biome-ignore lint/performance/noAwaitInLoops: each refusal must leave nothing behind
			await refused({ [path]: "x", "plugins/rocket.smx": rocket() });
		}
	});

	test("Titan's own plugins, SourceMod's own and the server key", async () => {
		await refused({ "plugins/titan-server.smx": rocket() });
		await refused({ "plugins/TITAN-api.smx": rocket() });
		await refused({ "plugins/admin-flatfile.smx": rocket() });
		await refused({
			"configs/titan/api.cfg": '"TitanAPI" {}',
			"plugins/rocket.smx": rocket(),
		});
	});

	test("nothing for a server, and a form that is not one", async () => {
		await refused({ "scripting/rocket.sp": "// source" });
		const form = formOf(SET());
		form.set("targets", "everywhere");
		expect((await post(admin, BASE, form)).status).toBe(400);
		const paths = formOf(SET());
		paths.set("paths", JSON.stringify(["plugins/rocket.smx"]));
		expect((await post(admin, BASE, paths)).status).toBe(400);
	});

	test("a server that does not exist", async () => {
		const res = await post(
			admin,
			BASE,
			formOf(SET(), { targets: { serverIds: [someId] } })
		);
		expect(res.status).toBe(400);
	});
});

describe("the check", () => {
	test("shows what the plugin says and stores nothing", async () => {
		const found = await check({
			"rocket.smx": fakeSmx({
				author: "Ana",
				libraries: [{ name: "lasers" }],
				name: "Rocket",
				natives: ["GameConfGetOffset", "LoadTranslations"],
				strings: ["rocket.phrases"],
				version: "1.4",
			}),
		});
		expect(found).toMatchObject({
			author: "Ana",
			existing: null,
			name: "Rocket",
			ok: true,
			version: "1.4",
		});
		expect(found.files.map(({ path }) => path)).toEqual(["plugins/rocket.smx"]);
		expect(found.missing.map(({ kind }) => kind)).toContain("library");
		expect(await PluginUploadModel.countDocuments({})).toBe(0);
		// The staff log leaves it out by its full path, which this app has not.
		expect(READ_ONLY_STAFF_ROUTES.has(`POST /api/servers${BASE}/check`)).toBe(
			true
		);
	});

	test("says which plugin of a server it takes the place of", async () => {
		const serverId = await addServer("203.0.113.7:27015");
		await ServerPluginsModel.create({
			plugins: [
				{
					error: "",
					file: "rocket.smx",
					name: "Old rocket",
					status: "running",
					version: "0.9",
				},
			],
			reportedAt: new Date(),
			serverId,
		});
		const { replaces } = await check(SET());
		expect(replaces).toHaveLength(1);
		expect(replaces[0]).toContain("already runs on 1 server");
	});
});

describe("versions", () => {
	test("a second upload is the next version and keeps the other files", async () => {
		const first = await save(SET());
		const next: Files = { "rocket.smx": rocket("2.0") };
		const found = await check(next);
		expect(found.existing).toMatchObject({ id: first.id, number: 1 });
		expect(found.kept.map(({ path }) => path)).toEqual(["gamedata/rocket.txt"]);

		const second = await save(next, { seen: seenOf(first) });
		expect(second).toMatchObject({ id: first.id, number: 2, version: "2.0" });
		expect(second.versions.map(({ number }) => number)).toEqual([2, 1]);
		expect(second.versions[0]?.files.map(({ path }) => path).sort()).toEqual([
			"gamedata/rocket.txt",
			"plugins/rocket.smx",
		]);

		const third = await save(next, { keep: "0", seen: seenOf(second) });
		expect(third.versions[0]?.files.map(({ path }) => path)).toEqual([
			"plugins/rocket.smx",
		]);
	});

	test("files without a plugin are an upload of their own", async () => {
		const files: Files = { "gamedata/rocket.txt": '"Games" {}' };
		const first = await save(files);
		expect(first).toMatchObject({ name: "rocket.txt", number: 1, version: "" });
		expect(first.versions[0]?.plugins).toEqual([]);
		expect((await logMessages())[0]).toContain("uploaded the files rocket.txt");
		const second = await save(files, { seen: seenOf(first) });
		expect(second).toMatchObject({ id: first.id, number: 2 });
	});

	test("new files for an uploaded plugin are its next version", async () => {
		const first = await save(SET());
		const next: Files = { "gamedata/rocket.txt": '"Games" { "tf" {} }' };
		const found = await check(next);
		expect(found.existing).toMatchObject({ id: first.id });
		expect(found.kept.map(({ path }) => path)).toEqual(["plugins/rocket.smx"]);
		const second = await save(next, { seen: seenOf(first) });
		expect(second).toMatchObject({ name: "Rocket", number: 2, version: "1.0" });
		expect(second.versions[0]?.plugins.map(({ file }) => file)).toEqual([
			"rocket.smx",
		]);
	});

	test("somebody else's change in between is not overwritten", async () => {
		const first = await save(SET());
		await save(SET("2.0"), { seen: seenOf(first) });
		for (const extra of [{ seen: seenOf(first) }, {}]) {
			// biome-ignore lint/performance/noAwaitInLoops: each must be refused on its own
			const res = await post(admin, BASE, formOf(SET("3.0"), extra));
			expect(res.status).toBe(409);
			expect(await errorCode(res)).toBe("PLUGIN_UPLOAD_CHANGED");
		}
		const stale = await send(admin, "POST", `${BASE}/${first.id}/return`, {
			revision: first.revision,
			version: 1,
		});
		expect(stale.status).toBe(409);
	});

	test("two uploads cannot share a file", async () => {
		await save(SET());
		const res = await post(
			admin,
			BASE,
			formOf({
				"gamedata/rocket.txt": '"Games" {}',
				"plugins/other.smx": fakeSmx({ name: "Other" }),
			})
		);
		expect(res.status).toBe(422);
	});

	test("one click goes back, and every step is in the staff log", async () => {
		const serverId = await addServer("203.0.113.7:27015");
		const targets = { serverIds: [serverId] };
		const first = await save(SET(), { targets });
		const second = await save(SET("2.0"), { seen: seenOf(first), targets });
		const res = await send(admin, "POST", `${BASE}/${first.id}/return`, {
			revision: second.revision,
			version: 1,
		});
		expect(res.status).toBe(200);
		const back = (await res.json()) as PluginUploadDetail;
		expect(back).toMatchObject({ number: 1, version: "1.0" });
		expect(back.servers[0]).toMatchObject({ state: "waiting", wants: 1 });

		const gone = await send(admin, "POST", `${BASE}/${first.id}/return`, {
			revision: back.revision,
			version: 9,
		});
		expect(gone.status).toBe(404);

		const removed = await send(admin, "POST", `${BASE}/${first.id}/remove`, {
			revision: back.revision,
		});
		expect(await removed.json()).toMatchObject({ removed: true, servers: [] });
		const restored = await send(admin, "POST", `${BASE}/${first.id}/restore`, {
			revision: back.revision + 1,
		});
		expect(await restored.json()).toMatchObject({ number: 1, removed: false });

		const log = await logMessages();
		expect(log).toHaveLength(5);
		expect(log[0]).toContain("uploaded the plugin Rocket 1.0 (version 1)");
		expect(log[1]).toContain("uploaded the plugin Rocket 2.0 (version 2)");
		expect(log[2]).toContain("on version 1 (was 2)");
		expect(log[3]).toContain("removed the uploaded plugin Rocket");
		expect(log[4]).toContain("put back the uploaded plugin Rocket");
	});
});

describe("where it goes", () => {
	test("servers, templates and game modes", async () => {
		const single = await addServer("203.0.113.1:27015");
		const templated = await addServer("203.0.113.2:27015");
		const packed = await addServer("203.0.113.3:27015");
		await addServer("203.0.113.4:27015");
		const template = await ServerTemplateModel.create({
			name: "MvM",
			serverIds: [templated],
		});
		const pack = await ServerConfigModel.create({
			key: `pack-${new mongoose.Types.ObjectId()}`,
			kind: "pack",
			matches: ["mge_*"],
			name: "MGE",
		});
		await ServerTemplateModel.create({
			name: "Training",
			packIds: [pack._id],
			serverIds: [packed],
		});
		const first = await save(SET(), { targets: { serverIds: [single] } });
		const res = await send(admin, "PUT", `${BASE}/${first.id}/targets`, {
			revision: first.revision,
			targets: {
				packIds: [String(pack._id)],
				serverIds: [single],
				templateIds: [String(template._id)],
			},
		});
		expect(res.status).toBe(200);
		const { servers } = (await res.json()) as PluginUploadDetail;
		expect(
			Object.fromEntries(servers.map((s) => [s.id, [s.state, s.modeOnly]]))
		).toEqual({
			[packed]: ["waiting", true],
			[single]: ["waiting", false],
			[templated]: ["waiting", false],
		});

		const list = (await (
			await send(mod, "GET", BASE)
		).json()) as PluginUploadList;
		expect(list.items[0]?.counts.waiting).toBe(3);
		expect(list.options.servers).toHaveLength(4);
		expect(list.options.packs).toEqual([
			{ id: String(pack._id), name: "MGE", serverIds: [packed] },
		]);
		expect((await logMessages()).at(-1)).toContain("template MvM, mode MGE");
	});
});
