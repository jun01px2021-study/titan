import { describe, expect, test } from "bun:test";

import {
	PLUGIN_UPLOAD_MAX_BYTES,
	PLUGIN_UPLOAD_TEXT_MAX_BYTES,
} from "./plugin-upload-paths";
import { planSponsoredPlugin } from "./sponsored-plugin-uploads";

const files = (...names: string[]) =>
	names.map((name) => ({ name, size: 100 }));

describe("planSponsoredPlugin", () => {
	test("a plugin with its source and settings is fine", () => {
		const plan = planSponsoredPlugin(
			files(
				"rocket.smx",
				"scripting/Rocket.sp",
				"scripting/include/rocket.inc",
				"gamedata/rocket.txt"
			)
		);
		expect(plan.problem).toBeNull();
		expect(plan.files.map(({ kind }) => kind)).toEqual([
			"plugin",
			"source",
			"source",
			"file",
		]);
	});

	test("every .smx needs the .sp of its name", () => {
		expect(planSponsoredPlugin(files("rocket.smx")).problem).toContain(
			"rocket.sp"
		);
		expect(
			planSponsoredPlugin(files("rocket.smx", "rocket.inc")).problem
		).toContain("rocket.sp");
		expect(
			planSponsoredPlugin(files("rocket.smx", "rocket.sp", "other.smx")).problem
		).toContain("other.sp");
	});

	test("source alone is no plugin", () => {
		expect(planSponsoredPlugin(files("rocket.sp")).problem).toContain(".smx");
		expect(planSponsoredPlugin([]).problem).toContain(".smx");
	});

	test("notes are left out", () => {
		const plan = planSponsoredPlugin(
			files("rocket.smx", "rocket.sp", "README.md", "LICENSE")
		);
		expect(plan.problem).toBeNull();
		expect(plan.leftOut).toEqual(["README.md", "LICENSE"]);
	});

	test("a name of Titan or SourceMod is refused", () => {
		for (const name of ["titan_core", "basebans"]) {
			expect(
				planSponsoredPlugin(files(`${name}.smx`, `${name}.sp`)).problem
			).toContain("Titan");
		}
	});

	test("ways out of the folder and hidden characters are refused", () => {
		for (const name of [
			"../rocket.sp",
			"C:/rocket.sp",
			"scripting\\rocket.sp",
			"rocket\u202Eps.sp",
			"rocket\u200B.sp",
		]) {
			expect(
				planSponsoredPlugin(files("rocket.smx", "rocket.sp", name)).problem
			).not.toBeNull();
		}
	});

	test("the same name twice, and too much, are refused", () => {
		expect(
			planSponsoredPlugin(files("rocket.smx", "rocket.sp", "Rocket.sp")).problem
		).toContain("twice");
		expect(
			planSponsoredPlugin([
				...files("rocket.smx"),
				{ name: "rocket.sp", size: PLUGIN_UPLOAD_TEXT_MAX_BYTES + 1 },
			]).problem
		).toContain("1 MB");
		expect(
			planSponsoredPlugin([
				...files("rocket.sp"),
				{ name: "rocket.smx", size: PLUGIN_UPLOAD_MAX_BYTES },
			]).problem
		).toContain("8 MB");
	});
});
