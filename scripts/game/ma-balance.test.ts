// The weapon bans and subtitles of the Machine Attacks maps (titantf/titan#1706):
// titan-ma-balance writes the files that ma-weapon-bans (titantf/Machine-Attacks)
// and translationhook read, so its buffers have to hold what the website sends.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { balanceBase } from "../../packages/contracts/src/balance/base";
import {
	BALANCE_TEXT_BREAKS_MAX,
	BALANCE_TEXT_MAX,
} from "../../packages/contracts/src/balance/lists";
import { loadSubtitles } from "../../packages/contracts/src/balance/subtitles";
import { BALANCE_GAME_LISTS } from "../../packages/game-contract/src/domains/balance";

const plugin = (name: string) =>
	readFileSync(
		join(import.meta.dir, "../../game/server/plugins", `${name}.sp`),
		"utf8"
	);
const source = plugin("titan-ma-balance");
const hook = plugin("translationhook");
const setting = (name: string, from = source) =>
	new RegExp(`^#define ${name} +"?([^"\\s]+)`, "mu").exec(from)?.[1];

loadSubtitles();

describe("titan-ma-balance", () => {
	test.each([
		["LIST_PATH", "LOADED_PATH"],
		["SUBS_PATH", "SUBS_LOADED"],
	])("%s is a list of the website, %s reports its version", (path, loaded) => {
		const [, , list] = setting(path)?.split("/") ?? [];
		expect(BALANCE_GAME_LISTS).toContain(
			list as (typeof BALANCE_GAME_LISTS)[number]
		);
		expect(setting(loaded)).toBe(`/balance/${list}/loaded`);
	});

	test("asks only where the plugin that uses the list is loaded, and runs nothing else", () => {
		expect(source).toContain("CommandExists(BANS_RELOAD)");
		expect(source).toContain("CommandExists(SUBS_RELOAD)");
		expect(source.match(/ServerCommand\(.*/gu)).toEqual([
			"ServerCommand(BANS_RELOAD);",
			"ServerCommand(SUBS_RELOAD);",
		]);
	});

	test("every weapon's item ids fit its buffer", () => {
		const longest = Math.max(
			...balanceBase("ma-bans").map(({ keys }) => keys.join(" ").length)
		);
		expect(longest).toBeLessThan(Number(setting("IDS_LEN")));
	});

	test("every subtitle fits, and translationhook reads the file it writes", () => {
		const lines = balanceBase("ma-subtitles");
		const longest = Math.max(...lines.map(({ keys }) => keys[0]?.length ?? 0));
		expect(longest).toBeLessThan(Number(setting("KEY_LEN")));
		// A line break is two characters in the file.
		expect(BALANCE_TEXT_MAX + BALANCE_TEXT_BREAKS_MAX).toBeLessThan(
			Number(setting("LINE_LEN"))
		);
		expect(setting("LINE_LEN")).toBe(setting("TEXT_LENGTH", hook));
		expect(setting("SUBS_FILE")).toBe(setting("CHANGED_FILE", hook));
		expect(hook).toContain(`RegServerCmd("${setting("SUBS_RELOAD")}"`);
	});
});
