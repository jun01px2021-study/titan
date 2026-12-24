// The weapon lists from titan.tf (titantf/titan#1706): tf2x1000 and tf2x10 read
// their config files first and put the website's versions over them, so a
// server still has weapons when the site is away.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
	BALANCE_ATTRIBUTES_MAX,
	BALANCE_LISTS,
	BALANCE_VALUE_MAX,
} from "../../packages/contracts/src/balance/lists";
import { BASES } from "./balance-base";

const PLUGINS = join(import.meta.dir, "../../game/server/plugins");
const read = (name: string) => readFileSync(join(PLUGINS, name), "utf8");
const balance = read("tf2x1000/balance.sp");
const ATTRIBUTES_RE = /#define BALANCE_ATTRIBUTES (\d+)/;

const HOSTS = [
	{ config: "x1000", list: "x1000", plugin: "tf2x1000.sp" },
	{ config: "x10", list: "x10", plugin: "tf2x10.sp" },
] as const;

describe("weapon lists from titan.tf", () => {
	for (const { config, list, plugin } of HOSTS) {
		const source = read(plugin);
		const setting = (name: string) =>
			new RegExp(`#define ${name} +"([^"]+)"`, "u").exec(source)?.[1];

		test(`${plugin}: the website's lists go over the config files`, () => {
			expect(source).toContain('#include "tf2x1000/balance.sp"');
			expect(source).toContain("Balance_FileRead(rawname);");
			expect(source).toContain("Balance_MapEnd();");
			// It loads without the API plugin's natives.
			expect(source).toContain("Balance_MarkOptional();");
		});

		test(`${plugin}: the lists and files are the website's`, () => {
			expect(setting("BALANCE_DEFAULT")).toBe(list);
			const over = BALANCE_LISTS[list].over as "ff2" | "x1000-mvm";
			expect(setting("BALANCE_TOP")).toBe(over);
			expect(BASES[list]).toBe(`${config}.default.txt`);
			expect(BASES[over]).toBe(
				`${config}.${setting("BALANCE_TOP_FILE")}.txt` as (typeof BASES)[typeof over]
			);
		});
	}

	test("tf2x1000 also has the list of the normal x1000 maps (#1924)", () => {
		const source = read("tf2x1000.sp");
		expect(source).toContain('#define BALANCE_OTHER      "x1000-pvp"');
		expect(source).toContain('#define BALANCE_OTHER_FILE "pvp"');
		expect(BASES["x1000-pvp"]).toBe("x1000.pvp.txt");
		// tf2x10 shares the include and keeps its two lists.
		expect(read("tf2x10.sp")).not.toContain("BALANCE_OTHER");
	});

	test("the plugins take every attribute the website lets through", () => {
		expect(Number(ATTRIBUTES_RE.exec(balance)?.[1])).toBe(
			BALANCE_ATTRIBUTES_MAX
		);
		// Plugin and game read a value into char[8].
		expect(BALANCE_VALUE_MAX).toBe(7);
	});
});
