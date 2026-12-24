// The themes screen's staff API (titantf/titan#330): mods look, admins choose;
// a choice is one `sm_theme` command for that server and one staff log row, and
// the page learns the server's answer and its next report.
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
} from "bun:test";
import type {
	ServerThemeList,
	ServerThemeState,
} from "@hype/contracts/staff-server-themes";
import { ThemeReportBody } from "@hype/game-contract";

import {
	buildApp,
	connect,
	db,
	disconnect,
	errorCode,
	freshData,
	logMessages,
	send,
} from "./maps-commands.testing";

const { GameServerModel, RconCommandModel, ServerThemesModel } = db;
const { ANSWER_WAIT_MS, recordThemeReport, serverTheme } = await import(
	"../../../services/servers/themes"
);

const admin = buildApp("admin");
const mod = buildApp("mod");
const BASE = "/admin/themes";
const MAP = "cp_dustbowl";

beforeAll(connect, 60_000);
beforeEach(freshData);
afterAll(disconnect);

const report = (patch: Partial<ThemeReportBody> = {}) =>
	ThemeReportBody.parse({
		always: "",
		every: "",
		from: "nobody",
		map: MAP,
		next: "",
		night: false,
		now: "",
		theme: "none",
		...patch,
	});

const newServer = () =>
	GameServerModel.create({ address: "203.0.113.7:27015", region: "SEA" });

async function reportedServer() {
	const server = await newServer();
	await recordThemeReport(server._id, report());
	return server;
}

const choose = (
	id: string,
	body: { map?: string; theme: string; where: string },
	as = admin
) => send(as, "POST", `${BASE}/${id}`, { map: MAP, ...body });

const commands = async () =>
	(await RconCommandModel.find().sort({ _id: 1 }).lean()).map(
		(row) => row.command
	);

describe("reading", () => {
	test("mods see every server; one that never reported says so", async () => {
		const reported = await reportedServer();
		await recordThemeReport(
			reported._id,
			report({ always: "night", from: "map", theme: "night" })
		);
		const quiet = await GameServerModel.create({
			address: "203.0.113.8:27015",
			region: "EU",
		});
		const res = await mod.request(BASE);
		expect(res.status).toBe(200);
		const list = (await res.json()) as ServerThemeList;
		const byId = new Map(list.items.map((item) => [item.id, item]));
		expect(byId.get(String(reported._id))).toMatchObject({
			always: "night",
			asked: null,
			from: "map",
			map: MAP,
			theme: "night",
		});
		expect(byId.get(String(quiet._id))).toMatchObject({
			from: "nobody",
			reportedAt: null,
			theme: "none",
		});
		const one = await mod.request(`${BASE}/${reported._id}`);
		expect((await one.json()) as ServerThemeState).toMatchObject({
			theme: "night",
		});
	});

	test("an unknown server is a 404", async () => {
		const id = new db.mongoose.Types.ObjectId();
		expect((await mod.request(`${BASE}/${id}`)).status).toBe(404);
	});
});

describe("choosing", () => {
	test("mods cannot", async () => {
		const server = await reportedServer();
		const res = await choose(
			String(server._id),
			{ theme: "night", where: "now" },
			mod
		);
		expect(res.status).toBe(403);
		expect(await commands()).toEqual([]);
	});

	test("sends the server the command of !themes and logs who chose", async () => {
		const server = await reportedServer();
		const id = String(server._id);
		const res = await choose(id, { theme: "night", where: "now" });
		expect(res.status).toBe(200);
		expect(((await res.json()) as ServerThemeState).asked).toMatchObject({
			answer: null,
			theme: "night",
			waiting: true,
			where: "now",
		});
		await choose(id, { theme: "random", where: "every" });
		await choose(id, { theme: "none", where: "always" });
		await choose(id, { theme: "auto", where: "always" });
		expect(await commands()).toEqual([
			`sm_theme night now ${MAP}`,
			`sm_theme random every ${MAP}`,
			`sm_theme off always ${MAP}`,
			`sm_theme auto always ${MAP}`,
		]);
		const logs = await logMessages();
		expect(logs).toHaveLength(4);
		expect(logs[0]).toContain(`chose the theme "Night" for ${MAP}`);
		expect(logs[3]).toContain(`took back the theme for ${MAP}, always`);
	});

	test("waits for the answer and the report after it, not forever", async () => {
		const server = await reportedServer();
		const id = String(server._id);
		await choose(id, { theme: "night", where: "now" });
		const at = (await ServerThemesModel.findOne().lean())?.asked?.at as Date;
		const later = (ms: number) => new Date(at.getTime() + ms);
		expect((await serverTheme(id, later(ANSWER_WAIT_MS))).asked).toMatchObject({
			answer: null,
			waiting: false,
		});
		await RconCommandModel.updateOne({}, { $set: { response: "Night: ok" } });
		// Answered, and its report has not come yet.
		await ServerThemesModel.updateOne(
			{},
			{ $set: { reportedAt: new Date(at.getTime() - 60_000) } }
		);
		expect((await serverTheme(id, later(1000))).asked).toMatchObject({
			answer: "Night: ok",
			waiting: true,
		});
		await recordThemeReport(
			server._id,
			report({ from: "admin", now: "night", theme: "night" }),
			later(2000)
		);
		expect(await serverTheme(id, later(3000))).toMatchObject({
			asked: { answer: "Night: ok", waiting: false },
			from: "admin",
			theme: "night",
		});
	});

	test("refuses a server without a report, a map that is over and unknown themes", async () => {
		const quiet = String((await newServer())._id);
		const night = { theme: "night", where: "now" };
		const none = await choose(quiet, night);
		expect(none.status).toBe(409);
		expect(await errorCode(none)).toBe("THEME_NO_REPORT");

		const server = await GameServerModel.create({
			address: "203.0.113.9:27015",
			region: "SEA",
		});
		await recordThemeReport(server._id, report());
		const id = String(server._id);
		const over = await choose(id, { ...night, map: "cp_badlands" });
		expect(over.status).toBe(409);
		expect(await errorCode(over)).toBe("THEME_MAP_CHANGED");

		for (const body of [
			{ theme: "eclipse", where: "now" },
			{ theme: "night", where: "next" },
			{ map: "a;quit", theme: "night", where: "every" },
		]) {
			// biome-ignore lint/performance/noAwaitInLoops: one refusal at a time
			expect((await choose(id, body)).status).toBe(400);
		}
		expect(await commands()).toEqual([]);
		// Saving for a map that ended a moment ago still works.
		const saved = await choose(id, {
			map: "cp_badlands",
			theme: "night",
			where: "always",
		});
		expect(saved.status).toBe(200);
		expect(await commands()).toEqual(["sm_theme night always cp_badlands"]);
	});
});
