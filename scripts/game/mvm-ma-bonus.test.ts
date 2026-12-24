// The buff briefcase of the regular MvM maps (titantf/titan#1792): one at a time, and none left
// behind. Source pins; the rules are tested in SourceMod (tests/test-titan-mvm-ma-bonus.sp).
// `bun run game:test`.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const DIR = join(import.meta.dir, "../../game/tf/addons/sourcemod/scripting");
const read = (path: string) =>
	readFileSync(join(DIR, path), "utf8").replaceAll("\r\n", "\n");
const bonus = read("titan-mvm/ma-bonus.sp");
const main = read("titan-mvm.sp");

/** The function whose first line contains `head`, to its closing brace. */
function code(source: string, head: string): string {
	const start = source.indexOf(head);
	if (start === -1) {
		throw new Error(`no function ${head}`);
	}
	return source.slice(start, source.indexOf("\n}\n", start));
}

describe("buff briefcase on regular MvM maps (#1792)", () => {
	test("it goes when the wave ends, the round stops or the plugin unloads", () => {
		for (const head of [
			"public void MaBonus_OnWaveEnd(",
			"void MaBonus_OnPluginEnd(",
			"static void MaBonus_Start(",
		]) {
			expect(code(bonus, head)).toContain("MaBonus_Remove();");
		}
		for (const event of ["mvm_wave_complete", "mvm_wave_failed"]) {
			expect(bonus).toContain(`HookEvent("${event}", MaBonus_OnWaveEnd`);
		}
		const tick = code(bonus, "public Action MaBonus_Tick(");
		expect(tick).toContain("if (!MaBonus_Here() || !MaBonus_WaveRuns())");
	});

	test("it knows the supply side quest's briefcase by its name", () => {
		const name = '"titan_sidequest_supply"';
		expect(bonus).toContain(`#define MA_BONUS_SUPPLY ${name}`);
		expect(read("titan-missions/sidequest-supply.sp")).toContain(
			`#define SQ_SUPPLY_NAME ${name}`
		);
	});

	test("titan-mvm runs it", () => {
		for (const call of [
			"MaBonus_Init();",
			"MaBonus_OnMapStart();",
			"MaBonus_OnPluginEnd();",
		]) {
			expect(main).toContain(call);
		}
	});
});
