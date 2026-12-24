// The files of a server besides its plugins (titantf/titan#1076): a server
// reports them with its own key, names with keys never get kept, and staff see
// which ones come from an upload and which of those are not there yet.
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { emptyTargets } from "@hype/contracts/staff-plugin-uploads";
import { ServerFilesModel } from "@hype/db";
import { isListedServerFile, isServerFilePath } from "@hype/game-contract";

import type { App } from "../../app";
import { clearGameDb, setupGameTests } from "../game/testing/setup";
import { createSimServer } from "../game/testing/sim";
import { saveUpload } from "./plugin-uploads/write";
import { serverFiles } from "./server-files";

let app: App;
const FILES = "/plugins/files";
const nothing = () => Promise.resolve();

beforeAll(async () => {
	app = await setupGameTests();
}, 120_000);

beforeEach(clearGameDb);

const file = (path: string, size = 10, languages?: string[]) => ({
	changed: 1_766_000_000,
	languages,
	path,
	size,
});

const textFile = (name: string, text: string) => ({
	bytes: new TextEncoder().encode(text),
	name,
});

describe("POST /plugins/files", () => {
	test("needs a valid server key", async () => {
		const res = await app.request(`/api/game/v1${FILES}`, {
			body: JSON.stringify({ files: [], more: 0 }),
			headers: {
				authorization: `Bearer gs_${"0".repeat(32)}${"x".repeat(12)}`,
				"content-type": "application/json",
			},
			method: "POST",
		});
		expect(res.status).toBe(401);
	});

	test("keeps the last list of the calling server only", async () => {
		const sim = await createSimServer(app);
		const other = await createSimServer(app);
		const res = await sim.request("POST", FILES, {
			files: [
				file("gamedata/sm-tf2.games/game.tf.txt", 2048),
				file("translations/common.phrases.txt", 4096, ["de", "pt_p"]),
				file("cfg/sourcemod/rocket.cfg"),
			],
			more: 2,
		});
		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({ ok: true });

		const mine = await serverFiles(sim.serverId);
		expect(mine.more).toBe(2);
		expect(mine.reportedAt).not.toBeNull();
		expect(mine.files.map(({ kind, origin }) => [kind, origin])).toEqual([
			["cfg", "server"],
			["gamedata", "titan"],
			["translations", "titan"],
		]);
		expect(mine.files[2]?.languages).toEqual(["de", "pt_p"]);
		const theirs = await serverFiles(other.serverId);
		expect(theirs).toMatchObject({ files: [], reportedAt: null });

		await sim.request("POST", FILES, {
			files: [file("configs/rocket.cfg")],
			more: 0,
		});
		const next = await serverFiles(sim.serverId);
		expect(next.files.map(({ path }) => path)).toEqual(["configs/rocket.cfg"]);
	});

	test("joins the parts of a long list", async () => {
		const sim = await createSimServer(app);
		const part = (index: number, path: string, more: number) =>
			sim.request("POST", FILES, { files: [file(path)], more, part: index });
		const paths = async () => {
			const list = await serverFiles(sim.serverId);
			return [list.more, ...list.files.map(({ path }) => path)];
		};
		await part(0, "gamedata/rocket.txt", 2);
		expect(await paths()).toEqual([2, "gamedata/rocket.txt"]);
		await part(1, "data/rocket.txt", 1);
		// The same part twice, after an answer that got lost.
		await part(1, "data/rocket.txt", 1);
		await part(2, "cfg/skill1.cfg", 0);
		expect(await paths()).toEqual([
			0,
			"cfg/skill1.cfg",
			"data/rocket.txt",
			"gamedata/rocket.txt",
		]);
		await part(0, "configs/rocket.cfg", 0);
		expect(await paths()).toEqual([0, "configs/rocket.cfg"]);
		expect((await part(10, "configs/rocket.cfg", 0)).status).toBe(400);
	});

	test("never keeps the name of a file with keys", async () => {
		const sim = await createSimServer(app);
		await sim.request("POST", FILES, {
			files: [
				file("configs/databases.cfg"),
				file("configs/api_key.txt"),
				file("configs/rocket.cfg"),
			],
			more: 0,
		});
		const doc = await ServerFilesModel.findOne({}).lean();
		expect(doc?.files.map(({ path }) => path)).toEqual(["configs/rocket.cfg"]);
	});

	test("refuses a path outside the reported folders", async () => {
		const sim = await createSimServer(app);
		const res = await sim.request("POST", FILES, {
			files: [file("logs/errors.txt")],
			more: 0,
		});
		expect(res.status).toBe(400);
		for (const path of ["cfg/../a.cfg", "/cfg/a.cfg", "cfg/", "data/.env"]) {
			expect(isServerFilePath(path)).toBe(false);
		}
	});
});

describe("files of an upload", () => {
	test("are called missing only when a server would list them", () => {
		for (const path of ["configs/a/b/c/x.cfg", "data/a/b/x.txt"]) {
			expect(isListedServerFile(path)).toBe(true);
		}
		for (const path of [
			"configs/a/b/c/d/x.cfg",
			"data/a/b/c/x.txt",
			"data/76561190000000000.txt",
			"plugins/rocket.smx",
		]) {
			expect(isListedServerFile(path)).toBe(false);
		}
	});

	test("show where they come from, and which are not there yet", async () => {
		const sim = await createSimServer(app);
		const config = '"Rocket" { "speed" "2" }';
		await saveUpload(
			{
				files: [
					textFile("gamedata/rocket.txt", '"Games" {}'),
					textFile("configs/rocket.cfg", config),
					textFile("configs/rocket-maps.cfg", '"Maps" {}'),
				],
				keep: true,
				seen: null,
				targets: { ...emptyTargets(), serverIds: [sim.serverId] },
			},
			nothing,
			nothing
		);
		// Nothing is called missing before the server's first list.
		expect((await serverFiles(sim.serverId)).files).toEqual([]);

		const report = (more: number) =>
			sim.request("POST", FILES, {
				files: [
					file("configs/rocket.cfg", config.length),
					file("gamedata/rocket.txt", 9999),
				],
				more,
			});
		await report(0);
		const { files } = await serverFiles(sim.serverId);
		expect(files.map(({ path, state }) => [path, state])).toEqual([
			["configs/rocket-maps.cfg", "missing"],
			["configs/rocket.cfg", "here"],
			["gamedata/rocket.txt", "different"],
		]);
		expect(files.filter(({ upload }) => upload === null)).toEqual([]);

		// A list that was cut short cannot say that a file is missing.
		await report(1);
		const cut = await serverFiles(sim.serverId);
		expect(cut.files.map(({ path }) => path)).not.toContain(
			"configs/rocket-maps.cfg"
		);
	});
});
