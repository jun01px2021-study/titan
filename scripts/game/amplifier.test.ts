// The Amplifier after a carry (titantf/titan#1709). MvM finishes a carried
// building at once and leaves m_flPercentageConstructed at 0, so only
// m_bBuilding says that it is built. Source pins. `bun run game:test`.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const source = readFileSync(
	join(
		import.meta.dir,
		"..",
		"..",
		"game",
		"server",
		"plugins",
		"Amplifier.sp"
	),
	"utf8"
).replaceAll("\r\n", "\n");

const body = (start: string) => {
	const from = source.indexOf(start);
	expect(from).toBeGreaterThan(-1);
	return source.slice(from, source.indexOf("\n}\n", from));
};

describe("Amplifier", () => {
	test("turns on when it is no longer building, also after a carry", () => {
		const finish = body("public Action Timer_Finish(");
		expect(finish).toContain('"m_bBuilding"');
		expect(finish).toContain('"m_bCarried"');
		expect(finish).not.toContain('"m_flPercentageConstructed"');
		expect(finish).toContain("g_bOn[ent] = true;");
	});

	test("stays level 1 without the game upgrading it again", () => {
		const level = body("void LevelOne(");
		expect(level).toContain('"m_iUpgradeLevel", 1)');
		expect(level).toContain('"m_iHighestUpgradeLevel", 1)');
		expect(body("public Action Timer_Finish(")).toContain("LevelOne(ent);");
		expect(body("void KeepAmp(")).toContain("LevelOne(amp);");
	});
});
