// The chat line with a new tank's health (titantf/titan#1694). Source pins:
// there is no SourcePawn VM in CI. The words and the grouping are tested in
// tests/test-titan-mvm-tank-line.sp and tests/test-titan-missions-sq-tank.sp.
// `bun run game:test`.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const DIR = join(import.meta.dir, "../../game/tf/addons/sourcemod/scripting");
const read = (path: string) =>
	readFileSync(join(DIR, path), "utf8").replaceAll("\r\n", "\n");
const line = read("titan-mvm/tank-line.sp");
const contract = read("titan-missions/sidequest-tank.sp");

/** The function whose first line contains `head`, to its closing brace. */
function code(source: string, head: string): string {
	const start = source.indexOf(head);
	if (start === -1) {
		throw new Error(`no function ${head}`);
	}
	return source.slice(start, source.indexOf("\n}\n", start));
}

describe("tank health in chat (#1694)", () => {
	test("every new tank gets a line, after its scaling", () => {
		const spawn = code(read("titan-mvm/entities.sp"), "void Hook_TankSpawn(");
		const scaled = spawn.indexOf("ScaleX1000_OnTank(entity);");
		expect(scaled).toBeGreaterThan(-1);
		expect(spawn.indexOf("TankLine_OnTank(entity);")).toBeGreaterThan(scaled);
	});

	test("a tank that is gone or destroyed is left out", () => {
		const one = code(line, "static void TankLine_Read(");
		expect(one).toContain("tank <= MaxClients || !IsValidEntity(tank)");
		expect(one).toContain("health <= 0");
	});

	test("chat, HUD and log have the same number", () => {
		const say = code(line, "static void TankLine_Say(");
		expect(say).toContain("TankLine_Hud(count, low, high,");
		expect(say).toContain("TankLine_Chat(count, low, high, TITAN_COLOR_GOLD,");
		expect(say).toContain('LogMessage("MvM tank line');
		expect(line).toContain("said %d, m_iHealth %d");
	});

	test("the tanks not said yet are forgotten with the map", () => {
		expect(code(read("titan-mvm.sp"), "public void OnMapEnd()")).toContain(
			"TankLine_OnMapEnd();"
		);
	});

	test("the contract's Tank is said once, with the health it came with", () => {
		const step = code(contract, "public Action SideQuestTank_StepTimer(");
		const gone = step.indexOf("tank <= MaxClients");
		expect(gone).toBeGreaterThan(-1);
		expect(step.indexOf("if (!s_bSqTankSaid)")).toBeGreaterThan(gone);
		expect(step).toContain(
			"SideQuestTank_Say(tank, s_iSqTankHealth, s_iSqTankMost);"
		);
	});
});
