// The game side of the plugins screen (titantf/titan#690): a server reports
// its plugins with its own key and reads the ones that are off; the
// store keeps the last report and a revision that changes with the list, and
// never hands a core plugin to the server.
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { mongoose, ServerPluginsModel } from "@hype/db";
import {
	isSwitchablePlugin,
	PluginReportBody,
	PluginWantedResponse,
} from "@hype/game-contract";

import type { App } from "../../app";
import { clearGameDb, setupGameTests } from "../game/testing/setup";
import { createSimServer } from "../game/testing/sim";
import { saveConfig } from "./configs";
import { getConfig } from "./configs/shared";
import {
	listPluginServers,
	recordPluginReport,
	serverPlugins,
	wantedPlugins,
} from "./plugins";

let app: App;
const REPORT = "/plugins/report";
const WANTED = "/plugins/wanted";

/** The server's exceptions with this plugin on or off, as staff save them. */
async function setException(serverId: string, name: string, on: boolean) {
	const key = `server-${serverId}`;
	const { revision } = await getConfig(key);
	await saveConfig(key, revision, { plugins: [{ name, on }] }, () =>
		Promise.resolve()
	);
	return serverPlugins(serverId);
}

beforeAll(async () => {
	app = await setupGameTests();
}, 120_000);

beforeEach(clearGameDb);

const plugin = (
	file: string,
	status: "running" | "failed" | "disabled" = "running",
	extra: Record<string, string> = {}
) => ({ error: "", file, name: file, status, version: "1.0", ...extra });

const REPORTED = [
	plugin("titan-api.smx"),
	plugin("titan-server.smx"),
	plugin("titan-mvm.smx", "running", { name: "Titan MvM", version: "2.4.1" }),
	plugin("funcommands.smx"),
	plugin("broken.smx", "failed", {
		error: "Native SDKHook_Foo was not found",
		name: "",
		version: "",
	}),
];

describe("POST /plugins/report", () => {
	test("needs a valid server key", async () => {
		const res = await app.request(`/api/game/v1${REPORT}`, {
			body: JSON.stringify({ plugins: [] }),
			headers: {
				authorization: `Bearer gs_${"0".repeat(32)}${"x".repeat(12)}`,
				"content-type": "application/json",
			},
			method: "POST",
		});
		expect(res.status).toBe(401);
	});

	test("stores the last report of the calling server only", async () => {
		const sim = await createSimServer(app);
		const other = await createSimServer(app);
		const res = await sim.request("POST", REPORT, { plugins: REPORTED });
		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({ ok: true });

		const mine = await serverPlugins(sim.serverId);
		expect(mine.server.reportedAt).not.toBeNull();
		expect(mine.server.counts).toEqual({ disabled: 0, failed: 1, running: 4 });
		const broken = mine.plugins.find((p) => p.file === "broken.smx");
		expect(broken?.error).toBe("Native SDKHook_Foo was not found");
		expect(mine.plugins.find((p) => p.file === "titan-api.smx")).toMatchObject({
			core: true,
			switchable: false,
		});
		const theirs = await serverPlugins(other.serverId);
		expect(theirs.plugins).toEqual([]);
		expect(theirs.server.reportedAt).toBeNull();

		// The next report replaces the last one.
		await sim.request("POST", REPORT, { plugins: [plugin("titan-api.smx")] });
		expect(
			(await serverPlugins(sim.serverId)).plugins.map((p) => p.file)
		).toEqual(["titan-api.smx"]);
	});

	test("refuses files outside plugins/ and the same file twice", async () => {
		const sim = await createSimServer(app);
		const statuses = await Promise.all(
			["../secret.smx", "/abs.smx", "notes.txt", "a/../b.smx"].map(
				async (file) =>
					(await sim.request("POST", REPORT, { plugins: [plugin(file)] }))
						.status
			)
		);
		expect(statuses).toEqual([400, 400, 400, 400]);
		const twice = await sim.request("POST", REPORT, {
			plugins: [plugin("a.smx"), plugin("A.smx")],
		});
		expect(twice.status).toBe(400);
		expect(await ServerPluginsModel.countDocuments({})).toBe(0);
	});

	test("cuts long texts instead of refusing them", () => {
		const parsed = PluginReportBody.parse({
			plugins: [plugin("long.smx", "failed", { error: "x".repeat(500) })],
		});
		expect(parsed.plugins[0]?.error.length).toBe(200);
	});
});

describe("GET /plugins/wanted", () => {
	test("needs a server key", async () => {
		const res = await app.request(`/api/game/v1${WANTED}`);
		expect(res.status).toBe(401);
	});

	test("revision 0 and nothing off until staff save an exception, then ETag/304", async () => {
		const sim = await createSimServer(app);
		const first = await sim.request("GET", WANTED);
		expect(first.status).toBe(200);
		expect(PluginWantedResponse.parse(await first.json())).toEqual({
			off: [],
			revision: 0,
			template: null,
		});
		await sim.request("POST", REPORT, { plugins: REPORTED });
		await setException(sim.serverId, "funcommands", false);

		const res = await sim.request("GET", WANTED);
		expect(await res.json()).toEqual({
			off: ["funcommands.smx"],
			revision: 1,
			template: null,
		});
		const again = await sim.request("GET", WANTED, undefined, {
			"if-none-match": res.headers.get("etag") ?? "",
		});
		expect(again.status).toBe(304);

		await setException(sim.serverId, "funcommands", true);
		const back = await sim.request("GET", WANTED, undefined, {
			"if-none-match": res.headers.get("etag") ?? "",
		});
		expect(back.status).toBe(200);
		expect(await back.json()).toEqual({ off: [], revision: 2, template: null });
	});

	test("never hands out a core plugin, even one stored by hand", async () => {
		const sim = await createSimServer(app);
		const serverId = new mongoose.Types.ObjectId(sim.serverId);
		await ServerPluginsModel.create({
			off: ["titan-api.smx", "TITAN-SERVER.smx", "x.smx"],
			revision: 3,
			serverId,
		});
		const wanted = await wantedPlugins(serverId);
		expect(wanted).toEqual({ off: ["x.smx"], revision: 3, template: null });
		expect(wanted.off.every(isSwitchablePlugin)).toBe(true);
	});
});

describe("store", () => {
	test("an exception is pending until the server's report shows it applied", async () => {
		const sim = await createSimServer(app);
		const serverId = new mongoose.Types.ObjectId(sim.serverId);
		await recordPluginReport(serverId, REPORTED);
		const off = await setException(sim.serverId, "funcommands", false);
		expect(off.plugins.find((p) => p.file === "funcommands.smx")).toMatchObject(
			{
				offFrom: "server",
				pending: true,
				status: "running",
				wantedOff: true,
			}
		);
		expect(off.server).toMatchObject({ offCount: 1, pending: 1, revision: 1 });

		// The next map: the server moved it and says so.
		await recordPluginReport(
			serverId,
			REPORTED.map((p) =>
				p.file === "funcommands.smx" ? { ...p, status: "disabled" as const } : p
			)
		);
		const applied = await serverPlugins(sim.serverId);
		expect(applied.server).toMatchObject({ pending: 0 });
		expect(applied.server.counts.disabled).toBe(1);

		// Switched back on: pending again until the server moves it back.
		const on = await setException(sim.serverId, "funcommands", true);
		expect(on.plugins.find((p) => p.file === "funcommands.smx")).toMatchObject({
			pending: true,
			wantedOff: false,
		});
		expect(on.server.revision).toBe(2);
	});

	test("a save that changes nothing keeps the revision", async () => {
		const sim = await createSimServer(app);
		await recordPluginReport(
			new mongoose.Types.ObjectId(sim.serverId),
			REPORTED
		);
		await setException(sim.serverId, "funcommands", false);
		const twice = await setException(sim.serverId, "funcommands", false);
		expect(twice.server.revision).toBe(1);
	});

	test("a file that is off and leaves the report still shows", async () => {
		const sim = await createSimServer(app);
		const serverId = new mongoose.Types.ObjectId(sim.serverId);
		await recordPluginReport(serverId, REPORTED);
		await setException(sim.serverId, "funcommands", false);
		await recordPluginReport(serverId, [plugin("titan-api.smx")]);
		const row = (await serverPlugins(sim.serverId)).plugins.find(
			(p) => p.file === "funcommands.smx"
		);
		expect(row).toMatchObject({
			status: null,
			switchable: true,
			wantedOff: true,
		});
		await setException(sim.serverId, "funcommands", true);
		expect((await wantedPlugins(serverId)).off).toEqual([]);
	});

	test("the list notes when a server last read its off list", async () => {
		const sim = await createSimServer(app);
		const serverId = new mongoose.Types.ObjectId(sim.serverId);
		const start = new Date("2026-01-01T00:00:00Z");
		const shown = async () => {
			const row = (await listPluginServers()).items.find(
				(item) => item.id === sim.serverId
			);
			return [row?.readAt, row?.readRevision];
		};
		expect(await shown()).toEqual([null, null]);
		await wantedPlugins(serverId, start);
		expect(await shown()).toEqual([start.toISOString(), 0]);
		await wantedPlugins(serverId, new Date(start.getTime() + 10_000));
		expect(await shown()).toEqual([start.toISOString(), 0]);
		await recordPluginReport(serverId, REPORTED);
		await setException(sim.serverId, "funcommands", false);
		const next = new Date(start.getTime() + 20_000);
		await wantedPlugins(serverId, next);
		expect(await shown()).toEqual([next.toISOString(), 1]);
	});
});
