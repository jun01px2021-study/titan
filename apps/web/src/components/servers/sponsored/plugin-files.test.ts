import { describe, expect, test } from "bun:test";

import { pickedFrom } from "../admin/plugin-uploads/picked-files";
import { checkPicked, placePicked, planPicked } from "./plugin-files";

const picked = (files: Record<string, string>) =>
	Object.entries(files).flatMap(([path, text]) =>
		pickedFrom([new File([text], path)]).map(({ file }) => ({ file, path }))
	);

const PLUGIN = { "rocket.smx": "x", "rocket.sp": "#include <sourcemod>" };

describe("the files of a sponsor's plugin", () => {
	test("a gamedata file without a folder gets its own", async () => {
		const placed = await placePicked(
			picked({ ...PLUGIN, "rocket.txt": '"Games"\n{\n}\n' })
		);
		expect(placed.map(({ path }) => path)).toEqual([
			"rocket.smx",
			"rocket.sp",
			"gamedata/rocket.txt",
		]);
	});

	test("the source is sent, and shown as something for staff", () => {
		const files = picked(PLUGIN);
		expect(planPicked(files)).toEqual({ problem: null, send: files });
		expect(checkPicked(files)).toMatchObject([
			{ path: "plugins/rocket.smx", problem: null, skipped: null },
			{ path: null, problem: null, skipped: "Source, for staff to read" },
		]);
	});

	test("without its source a plugin is not sent", () => {
		expect(planPicked(picked({ "rocket.smx": "x" })).problem).toContain(
			"rocket.sp"
		);
	});

	test("notes stay behind", () => {
		const files = picked({ ...PLUGIN, "README.md": "Hello" });
		expect(planPicked(files).send.map(({ path }) => path)).toEqual([
			"rocket.smx",
			"rocket.sp",
		]);
	});

	test("a plugin titan runs itself says why it cannot go", () => {
		const files = picked({ "discord.smx": "x", "discord.sp": "x" });
		expect(checkPicked(files)[0]?.problem).toBeTruthy();
		expect(planPicked(files).problem).toContain("discord.smx");
	});
});
