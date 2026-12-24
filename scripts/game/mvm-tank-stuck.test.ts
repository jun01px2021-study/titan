// A tank that is stuck or off its path no longer holds up a wave
// (titantf/titan#1853): the watch is part of titan-mvm, and the Hellburg
// mission's tanks drive slowly enough to stay on their path. The rules
// themselves are tested in tests/test-titan-mvm-tank-stuck.sp.
// `bun run game:test`.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const GAME = join(import.meta.dir, "..", "..", "game");
const read = (rel: string) =>
	readFileSync(join(GAME, rel), "utf8").replaceAll("\r\n", "\n");
const plugin = (rel: string) => read(`tf/addons/sourcemod/scripting/${rel}`);

const SPEED = /^\s*Speed\s+(\d+)/m;

/** Every Speed in a mission file's Tank blocks. */
function tankSpeeds(pop: string) {
	return [...pop.matchAll(/^\s*Tank\s*\n\s*\{([\s\S]*?)\n\s*\}/gm)].flatMap(
		(tank) => {
			const speed = SPEED.exec(tank[1] ?? "");
			return speed ? [Number(speed[1])] : [];
		}
	);
}

describe("stuck MvM tanks (#1853)", () => {
	test("the watch is hooked into the plugin", () => {
		const main = plugin("titan-mvm.sp");
		expect(main).toContain("\tTankStuck_Init();\n");
		expect(main).toContain("\tTankStuck_OnMapStart();\n");
		expect(plugin("titan-mvm/entities.sp")).toContain(
			"\tTankStuck_OnTank(entity);\n"
		);
	});

	test("a stuck tank is killed by damage, never removed", () => {
		const watch = plugin("titan-mvm/tank-stuck.sp");
		expect(watch).toContain("DMG_CRUSH");
		expect(watch).not.toContain("RemoveEntity(");
	});

	test("no Hellburg tank is fast enough to leave the path", () => {
		const speeds = tankSpeeds(
			read("custom/mvm/population-community/mvm_hellburg_nor_default.pop")
		);
		// Above 200 a tank drifts more than 25 units off the path in its curves,
		// at 750 about 260: into the pit.
		expect(speeds).toEqual([50, 150, 75, 25]);
	});
});
