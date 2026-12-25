// No launcher pack replaces one of TF2's own files by accident (#2083).
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { makeVpk } from "./source-fixtures";
import {
	assertNoStockClash,
	MEANT_REPLACEMENTS,
	readStockPaths,
	stockClashes,
} from "./stock-files";

const SPY = "materials/models/player/spy/spy_head_blue.vtf";
const SKIN = "materials/models/player/female_spy/spy_head_blue.vtf";
const ICON = "materials/hud/leaderboard_class_scout.vtf";
const files = (...paths: string[]) => paths.map((path) => ({ path }));

describe("packs and TF2's own files (#2083)", () => {
	let dir = "";
	let stock: ReadonlySet<string> = new Set();

	beforeAll(async () => {
		dir = await mkdtemp(join(tmpdir(), "stock-files-"));
		await mkdir(join(dir, "tf"));
		await mkdir(join(dir, "empty"));
		await writeFile(
			join(dir, "tf/tf2_textures_dir.vpk"),
			makeVpk([
				["vtf", "materials/models/player/spy", "Spy_Head_Blue"],
				["vtf", "materials/hud", "leaderboard_class_scout"],
			])
		);
		stock = await readStockPaths([join(dir, "tf")]);
	});
	afterAll(() => rm(dir, { force: true, recursive: true }));

	test("reads the stock listings in lower case, and needs one", async () => {
		expect([...stock].sort()).toEqual([ICON, SPY]);
		await expect(readStockPaths([join(dir, "empty")])).rejects.toThrow("vpk");
	});

	test("finds a file on TF2's path whatever its case, not a skin's own", () => {
		const upper = SPY.replace("spy_head", "Spy_Head");
		expect(stockClashes(files(SKIN, upper, ICON), stock)).toEqual([upper]);
	});

	test("a publish with such a file fails and names it", () => {
		expect(() => assertNoStockClash("core", files(SKIN, SPY), stock)).toThrow(
			SPY
		);
		expect(() =>
			assertNoStockClash("core", files(SKIN, ICON), stock)
		).not.toThrow();
	});

	test("a publish without a stock listing fails, but not for maps only", () => {
		const none = new Set<string>();
		expect(() => assertNoStockClash("core", files(SKIN), none)).toThrow(
			"--stock"
		);
		expect(() =>
			assertNoStockClash("maps", files("maps/a.bsp"), none)
		).not.toThrow();
	});

	test("the allowed list is lower case and never a whole player class", () => {
		for (const start of MEANT_REPLACEMENTS) {
			expect(start).toBe(start.toLowerCase());
			expect(start).not.toContain("models/player/");
		}
	});
});
