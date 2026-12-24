// biome-ignore-all lint/performance/useTopLevelRegex: each pattern is used once, next to the rule it pins
// The in-game browser of challenge cards (#111). Source pins: there is no
// SourcePawn VM in CI.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "../..");
const read = (path: string) =>
	readFileSync(join(ROOT, path), "utf8").replaceAll("\r\n", "\n");
const plugin = (name: string) =>
	read(`game/tf/addons/sourcemod/scripting/titan-challenges/${name}.sp`);

const actions = plugin("cards_actions");
const cards = plugin("cards");
const create = plugin("cards_create");
const menu = plugin("cards_menu");
const contract = read("packages/contracts/src/challenge-cards.ts");
const errors = read("apps/server/src/services/challenge-cards/errors.ts");

/** The number of `name: 5,` in CARD_LIMITS. */
const limit = (name: string) =>
	new RegExp(`\\b${name}: (\\d+),`).exec(contract)?.[1];
/** The number of `#define NAME 5` in a plugin file. */
const define = (source: string, name: string) =>
	new RegExp(`#define ${name}\\s+(\\d+)`).exec(source)?.[1];

describe("the browser", () => {
	test("!challenges opens it", () => {
		expect(plugin("menus")).toMatch(
			/StrEqual\(item, "Cards"\)\)\s*\{\s*CardsMenu_Main\(client\);/u
		);
	});

	test("it has every list, create and search", () => {
		for (const [key, label] of [
			["create", "Create a card"],
			["mine", "My challenges"],
			["trending", "Trending"],
			["top", "Top rated"],
			["completed", "Completed"],
			["search", "Search"],
		]) {
			expect(menu).toContain(`menu.AddItem("${key}", "${label}");`);
		}
	});

	test("search waits for the next chat line and says so", () => {
		expect(create).toContain('"Waiting for input... %s"');
		expect(create).toContain('"type in chat to search"');
		expect(create).toContain("TitanChat_CaptureInput(client,");
	});
});

describe("the plugin and the server agree", () => {
	test("on the limits", () => {
		expect(define(cards, "CARDS_MAX")).toBe(limit("active"));
		expect(define(cards, "CARD_NAME_MIN")).toBe(limit("nameMin"));
		expect(define(cards, "CARD_NAME_MAX")).toBe(limit("nameMax"));
		expect(define(create, "CARD_SEARCH_MIN")).toBe(limit("searchMin"));
		expect(define(create, "CARD_SEARCH_MAX")).toBe(limit("searchMax"));
	});

	test("on the codes: each one has its own line for the player", () => {
		const codes = [...errors.matchAll(/code: "(CARD_[A-Z_]+)"/gu)];
		expect(codes.length).toBeGreaterThan(5);
		for (const [, code] of codes) {
			expect(actions).toContain(`StrEqual(code, "${code}")`);
		}
	});
});
