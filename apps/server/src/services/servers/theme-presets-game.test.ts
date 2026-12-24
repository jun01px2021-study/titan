// The map theme presets as the game servers use them (titantf/titan#1857):
// every server reads them, and an admin on one of our servers saves, deletes
// and puts a theme on every server, when they may do that everywhere.
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { PLAIN_THEME_LOOK } from "@hype/contracts/staff-server-theme-looks";
import { RconCommandModel, RoleGrantModel, ServerLogModel } from "@hype/db";
import type { MapThemePresetsResponse } from "@hype/game-contract";

import type { App } from "../../app";
import { clearGameDb, setupGameTests } from "../game/testing/setup";
import { createSimServer } from "../game/testing/sim";
import { recordThemeReport } from "./themes";

let app: App;
const ADMIN = "76561198000000101";
const PLAYER = "76561198000000102";
const SAVE = "/themes/presets/save";
const REPORT = {
	always: "",
	every: "",
	from: "nobody" as const,
	map: "koth_harvest_final",
	next: "",
	night: false,
	now: "",
	theme: "none",
};
const FOG = { ...PLAIN_THEME_LOOK, light: 2 };

beforeAll(async () => {
	app = await setupGameTests(["ServerThemePreset"]);
}, 120_000);

beforeEach(async () => {
	await clearGameDb();
	await RoleGrantModel.create({ flags: "bi", steamId: ADMIN });
});

type Sim = Awaited<ReturnType<typeof createSimServer>>;

const presetsOf = async (sim: Sim) =>
	(
		(await (
			await sim.request("GET", "/themes/presets")
		).json()) as MapThemePresetsResponse
	).presets;

describe("presets in the game", () => {
	test("one saved on a server is there on another", async () => {
		const here = await createSimServer(app);
		const there = await createSimServer(app);
		expect(await presetsOf(there)).toEqual([]);
		const res = await here.request("POST", SAVE, {
			look: FOG,
			steamId: ADMIN,
			title: "Low fog",
		});
		expect(res.status).toBe(200);
		expect(await res.json()).toMatchObject({ saved: "lowfog" });
		expect(await presetsOf(there)).toMatchObject([
			{ look: FOG, name: "lowfog", title: "Low fog" },
		]);
		expect((await ServerLogModel.findOne().lean())?.message).toContain(
			`<${ADMIN}><>" made the map theme preset "Low fog"`
		);

		const renamed = await there.request("POST", SAVE, {
			name: "lowfog",
			steamId: ADMIN,
			title: "Deep fog",
		});
		expect(renamed.status).toBe(200);
		expect((await presetsOf(here))[0]).toMatchObject({
			look: FOG,
			name: "lowfog",
			title: "Deep fog",
		});

		const gone = await there.request("POST", "/themes/presets/delete", {
			name: "lowfog",
			steamId: ADMIN,
		});
		expect(await gone.json()).toEqual({ presets: [] });
	});

	test("not for a player, an admin of one server or a server that is not ours", async () => {
		const sim = await createSimServer(app);
		const body = { look: FOG, steamId: PLAYER, title: "Low fog" };
		expect((await sim.request("POST", SAVE, body)).status).toBe(403);
		await RoleGrantModel.create({
			flags: "bi",
			servers: [String(sim.serverId)],
			steamId: PLAYER,
		});
		expect((await sim.request("POST", SAVE, body)).status).toBe(403);
		const other = await createSimServer(app, { trust: "community" });
		const asAdmin = { ...body, steamId: ADMIN };
		expect((await other.request("POST", SAVE, asAdmin)).status).toBe(403);
		expect(await presetsOf(sim)).toEqual([]);
	});

	test("a new one needs a name and a look, a change needs something", async () => {
		const sim = await createSimServer(app);
		const post = async (body: object) =>
			(await sim.request("POST", SAVE, { steamId: ADMIN, ...body })).status;
		expect(await post({ title: "Low fog" })).toBe(400);
		expect(await post({ look: FOG })).toBe(400);
		expect(await post({ name: "lowfog" })).toBe(400);
		expect(await post({ name: "lowfog", title: "Low fog" })).toBe(404);
	});

	test("a theme goes to every server that has themes", async () => {
		const here = await createSimServer(app);
		const there = await createSimServer(app);
		await createSimServer(app);
		await Promise.all(
			[here, there].map((sim) =>
				recordThemeReport(
					sim.serverId as unknown as Parameters<typeof recordThemeReport>[0],
					REPORT
				)
			)
		);
		const res = await here.request("POST", "/themes/every", {
			steamId: ADMIN,
			theme: "nightfall",
		});
		expect(await res.json()).toEqual({ servers: 2 });
		const rows = await RconCommandModel.find().lean();
		expect(rows.map((row) => row.command)).toEqual([
			"sm_theme nightfall every",
			"sm_theme nightfall every",
		]);
	});
});
