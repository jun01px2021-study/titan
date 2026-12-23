// The game side of the balance lists (titantf/titan#1706): a server reads the
// live version with its own key, says which one it uses, and is told once what
// changed for its chat line.
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { balanceBase } from "@hype/contracts/balance/base";
import { mongoose } from "@hype/db";
import type { BalanceListResponse } from "@hype/game-contract";

import type { App } from "../../app";
import { clearGameDb, setupGameTests } from "../game/testing/setup";
import { createSimServer } from "../game/testing/sim";
import { balanceList, rollBackBalance, saveBalance } from "./versions";

let app: App;
const LIST = "/balance/x1000";
const BAT = "tf_weapon_bat";
const MEDI_GUN = "tf_weapon_medigun";
const userId = String(new mongoose.Types.ObjectId());
const log = () => Promise.resolve();

beforeAll(async () => {
	app = await setupGameTests();
}, 120_000);

beforeEach(clearGameDb);

const saveBat = (base: number, damage: string) =>
	saveBalance({
		base,
		edits: [{ attributes: [{ name: "damage bonus", value: damage }], id: BAT }],
		list: "x1000",
		log,
		userId,
	});

type Sim = Awaited<ReturnType<typeof createSimServer>>;
const read = async (sim: Sim) =>
	(await (await sim.request("GET", LIST)).json()) as BalanceListResponse;
const loaded = (sim: Sim, version: number) =>
	sim.request("POST", `${LIST}/loaded`, { version });

describe("GET /balance/:list", () => {
	test("needs a server key, and a list that exists", async () => {
		expect((await app.request(`/api/game/v1${LIST}`)).status).toBe(401);
		const sim = await createSimServer(app);
		expect((await sim.request("GET", "/balance/nope")).status).toBe(400);
	});

	test("the file until staff save something, then every weapon", async () => {
		const sim = await createSimServer(app);
		expect(await read(sim)).toEqual({
			changed: [],
			list: "x1000",
			version: 0,
			weapons: [],
		});
		await saveBat(0, "8");
		const now = await read(sim);
		expect(now.version).toBe(1);
		expect(now.weapons).toHaveLength(balanceBase("x1000").length);
		expect(now.weapons.find(({ keys }) => keys.includes(BAT))).toEqual({
			attributes: [{ name: "damage bonus", value: "8" }],
			keys: ["tf_weapon_bat", "190", "660"],
		});
	});

	test("names what changed since the server's own last version", async () => {
		const sim = await createSimServer(app);
		const other = await createSimServer(app);
		await loaded(sim, 0);
		await saveBat(0, "8");
		expect((await read(sim)).changed).toEqual(["Bat"]);
		// It never said what it ran: nothing to compare with.
		expect((await read(other)).changed).toEqual([]);
		expect((await loaded(sim, 1)).status).toBe(200);
		expect((await read(sim)).changed).toEqual([]);

		await rollBackBalance({ base: 1, list: "x1000", log, to: 0, userId });
		const back = await read(sim);
		expect([back.version, back.changed]).toEqual([2, ["Bat"]]);
	});

	test("with a list on top, names only what still plays by this one", async () => {
		const sim = await createSimServer(app);
		await loaded(sim, 0);
		await saveBat(0, "8");
		await saveBalance({
			base: 1,
			edits: [
				{ attributes: [{ name: "heal rate bonus", value: "2" }], id: MEDI_GUN },
			],
			list: "x1000",
			log,
			userId,
		});
		expect((await read(sim)).changed.sort()).toEqual(["Bat", "Medi Gun"]);
		const over = await sim.request("GET", `${LIST}?over=x1000-mvm`);
		expect(((await over.json()) as BalanceListResponse).changed).toEqual([
			"Medi Gun",
		]);
		const wrong = await sim.request("GET", `${LIST}?over=nope`);
		expect(wrong.status).toBe(400);
	});
});

test("staff see the version each server runs", async () => {
	const sim = await createSimServer(app);
	await loaded(sim, 0);
	await saveBat(0, "8");
	const before = await balanceList("x1000");
	expect(before.servers.map(({ id, version }) => [id, version])).toEqual([
		[String(sim.serverId), 0],
	]);
	await loaded(sim, 1);
	expect((await balanceList("x1000")).servers[0]?.version).toBe(1);
});
