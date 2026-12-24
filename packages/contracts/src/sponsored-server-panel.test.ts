import { describe, expect, test } from "bun:test";

import {
	SPONSORED_SETTINGS,
	sponsoredSetting,
	sponsoredSettingProblem,
} from "./sponsored-server-panel";

describe("sponsoredSettingProblem", () => {
	test("takes switches as 0 or 1 only", () => {
		expect(sponsoredSettingProblem("sv_alltalk", "1")).toBeNull();
		expect(sponsoredSettingProblem("sv_alltalk", "0")).toBeNull();
		expect(sponsoredSettingProblem("sv_alltalk", "2")).toContain("on or off");
	});

	test("takes whole numbers inside the limits", () => {
		expect(sponsoredSettingProblem("mp_timelimit", "30")).toBeNull();
		for (const value of ["4", "181", "-5", "30.5", "", "30;quit", "0x1e"]) {
			expect(sponsoredSettingProblem("mp_timelimit", value)).toContain(
				"whole number"
			);
		}
	});

	test("refuses every other setting", () => {
		for (const name of [
			"rcon_password",
			"sv_cheats",
			"sv_pure",
			"sv_downloadurl",
			"hostname",
			"exec",
		]) {
			expect(sponsoredSetting(name)).toBeNull();
			expect(sponsoredSettingProblem(name, "1")).toContain("cannot be changed");
		}
	});

	test("names are lower case and unique", () => {
		const names = SPONSORED_SETTINGS.map(({ name }) => name);
		expect(new Set(names).size).toBe(names.length);
		expect(names.every((name) => name === name.toLowerCase())).toBe(true);
	});
});
