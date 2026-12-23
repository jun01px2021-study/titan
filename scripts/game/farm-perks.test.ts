// Farm perks (#1754): the plugin's menu shows the perks, prices and speeds the
// website charges and accepts, and the docs name the same prices.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
	FARM_ALL_PERKS,
	FARM_PERK_RULES,
	FARM_PERKS,
	FARM_POOLS,
} from "../../packages/game-contract/src";

const ROOT = join(import.meta.dir, "../..");
const PLUGIN = "game/server/plugins/achievement_strange/farm_pure.sp";
const read = (path: string) => readFileSync(join(ROOT, path), "utf8");
const plugin = read(PLUGIN);
const docs = read("apps/fumadocs/content/docs/servers/index.mdx");

const define = (name: string) =>
	Number(new RegExp(`#define ${name}\\s+(\\d+)`, "u").exec(plugin)?.[1]);

/** The text between the braces of one array. */
const body = (name: string) =>
	new RegExp(`${name}\\[[^=]*=\\s*\\{([^}]*)\\}`, "u").exec(plugin)?.[1] ?? "";
const strings = (name: string) =>
	[...body(name).matchAll(/"([^"]*)"/gu)].map((m) => m[1]);
const numbers = (name: string) =>
	[...body(name).matchAll(/\d+/gu)].map((m) => Number(m[0]));

describe("farm perks: plugin and website agree", () => {
	test("the same perks in the same order", () => {
		expect(strings("g_sFarmPoolIds")).toEqual([...FARM_POOLS]);
		expect(strings("g_sFarmPoolNames")).toHaveLength(FARM_POOLS.length);
		expect(strings("g_sFarmPoolTexts")).toHaveLength(FARM_POOLS.length);
		expect(define("FARM_POOLS")).toBe(FARM_PERKS.length + 1);
		expect(define("FARM_ALL_PERKS")).toBe(FARM_ALL_PERKS);
	});

	test("the same prices", () => {
		expect(define("FARM_GEMS")).toBe(FARM_PERK_RULES.gemsPerMinute);
		expect(define("FARM_GEMS_ALL")).toBe(FARM_PERK_RULES.gemsPerMinuteAll);
	});

	test("every offer and speed is accepted", () => {
		const minutes = numbers("g_iFarmMinutes");
		expect(minutes).toContain(FARM_PERK_RULES.maxMinutes);
		expect(Math.min(...minutes)).toBeGreaterThanOrEqual(1);
		expect(Math.max(...minutes)).toBeLessThanOrEqual(
			FARM_PERK_RULES.maxMinutes
		);
		const rates = numbers("g_iFarmRates");
		expect(rates[0]).toBe(FARM_PERK_RULES.rateMin);
		expect(rates.at(-1)).toBe(FARM_PERK_RULES.rateMax);
		expect(rates).toEqual(rates.toSorted((a, b) => a - b));
		expect(rates).toContain(define("FARM_RATE_FIRST"));
	});

	test("the docs name the same prices and rewards", () => {
		const gems = (amount: number) => `${amount.toLocaleString("en-US")} gems`;
		for (const [label, minutes] of [
			["1 minute", 1],
			["1 hour", 60],
			["10 hours", 600],
		] as const) {
			const one = gems(minutes * FARM_PERK_RULES.gemsPerMinute);
			const all = gems(minutes * FARM_PERK_RULES.gemsPerMinuteAll);
			expect(docs).toContain(`| ${label} | ${one} | ${all} |`);
		}
		expect(docs).toContain(`Every ${FARM_PERK_RULES.targetSeconds / 60} min`);
		expect(docs).toContain(`up to ${FARM_PERK_RULES.earnPerDay / 60} minutes`);
	});
});
