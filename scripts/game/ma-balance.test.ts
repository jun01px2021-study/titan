// The weapon bans of the Machine Attacks maps (titantf/titan#1706): titan-ma-balance
// writes the file that ma-weapon-bans (titantf/Machine-Attacks) reads, so its
// buffers have to hold what the website sends.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { balanceBase } from "../../packages/contracts/src/balance/base";
import { BALANCE_GAME_LISTS } from "../../packages/game-contract/src/domains/balance";

const source = readFileSync(
	join(import.meta.dir, "../../game/server/plugins/titan-ma-balance.sp"),
	"utf8"
);
const setting = (name: string) =>
	new RegExp(`^#define ${name} +"?([^"\\s]+)`, "mu").exec(source)?.[1];

describe("titan-ma-balance", () => {
	test("asks for the ban list and reports the version", () => {
		const [, , list] = setting("LIST_PATH")?.split("/") ?? [];
		expect(BALANCE_GAME_LISTS).toContain(
			list as (typeof BALANCE_GAME_LISTS)[number]
		);
		expect(setting("LOADED_PATH")).toBe(`/balance/${list}/loaded`);
	});

	test("asks only where ma-weapon-bans is loaded, and runs nothing else", () => {
		expect(source).toContain("CommandExists(BANS_RELOAD)");
		expect(source.match(/ServerCommand\(.*/gu)).toEqual([
			"ServerCommand(BANS_RELOAD);",
		]);
	});

	test("every weapon's item ids fit its buffer", () => {
		const longest = Math.max(
			...balanceBase("ma-bans").map(({ keys }) => keys.join(" ").length)
		);
		expect(longest).toBeLessThan(Number(setting("IDS_LEN")));
	});
});
