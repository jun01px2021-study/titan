// The game side of the themes screen (titantf/titan#330): a server reports the
// theme of its map with its own key, and the store keeps its last report.
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";

import type { App } from "../../app";
import { clearGameDb, setupGameTests } from "../game/testing/setup";
import { createSimServer } from "../game/testing/sim";
import { serverTheme } from "./themes";

let app: App;
const REPORT = "/themes/report";
const NIGHT = {
	always: "night",
	every: "random",
	from: "map",
	map: "koth_harvest_final",
	next: "",
	night: false,
	now: "",
	theme: "night",
};

beforeAll(async () => {
	app = await setupGameTests();
}, 120_000);

beforeEach(clearGameDb);

describe("POST /themes/report", () => {
	test("keeps the last report of the calling server only", async () => {
		const sim = await createSimServer(app);
		const other = await createSimServer(app);
		const res = await sim.request("POST", REPORT, NIGHT);
		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({ ok: true });
		expect(await serverTheme(sim.serverId)).toMatchObject(NIGHT);
		expect((await serverTheme(other.serverId)).reportedAt).toBeNull();

		const plain = { ...NIGHT, always: "", from: "every", theme: "storm" };
		await sim.request("POST", REPORT, plain);
		expect(await serverTheme(sim.serverId)).toMatchObject(plain);
	});

	test("takes a theme the website does not know, not a broken report", async () => {
		const sim = await createSimServer(app);
		const post = async (patch: object) =>
			(await sim.request("POST", REPORT, { ...NIGHT, ...patch })).status;
		expect(await post({ theme: "eclipse" })).toBe(200);
		expect(await post({ theme: "" })).toBe(400);
		expect(await post({ from: "somebody" })).toBe(400);
		expect(await post({ map: "a b" })).toBe(400);
	});
});
