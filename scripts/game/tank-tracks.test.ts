// The rogue Tank's tracks are held to its body (titantf/titan#1671). Source
// pins: there is no SourcePawn VM in CI (the cases with real entities are in
// tests/test-titan-missions-sq-tank.sp). `bun run game:test`.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const DIR = join(import.meta.dir, "../../game/tf/addons/sourcemod/scripting");
const read = (path: string) => readFileSync(join(DIR, path), "utf8");
const tank = read("titan-missions/sidequest-tank.sp");
const rules = read("titan-missions/sidequest-tank-rules.sp");

/** The function whose first line contains `head`, to its closing brace. */
function code(source: string, head: string): string {
	const start = source.indexOf(head);
	if (start === -1) {
		throw new Error(`no function ${head}`);
	}
	return source.slice(start, source.indexOf("\n}\n", start));
}

describe("rogue Tank tracks (#1671)", () => {
	test("a held track has no movement of its own", () => {
		// Clients merge an entity's bones only while its move type is NONE.
		const hold = code(rules, "stock void SideQuestTank_Hold(");
		const parent = hold.indexOf('"SetParent"');
		const still = hold.indexOf("SetEntityMoveType(track, MOVETYPE_NONE)");
		expect(parent).toBeGreaterThan(-1);
		expect(still).toBeGreaterThan(parent);
		expect(hold).toContain("| SQ_TANK_MERGE");
	});

	test("the Tank holds its tracks and logs it", () => {
		const add = code(tank, "static bool SideQuestTank_AddTrack(");
		expect(add).toContain("SideQuestTank_Hold(tank, track)");
		expect(tank).toContain("of 2 tracks attached to its body");
	});

	test("the tracks turn while it drives and stop when it stands", () => {
		const step = code(tank, "public Action SideQuestTank_StepTimer(");
		expect(step).toContain("SideQuestTank_Roll(0.0, 0.0)");
		expect(step).toContain("SideQuestTank_Roll(s_flSqTankSpeed,");
	});

	test("the tracks go with the Tank, destroyed or at the end", () => {
		const blow = code(tank, "static void SideQuestTank_Blow(");
		const end = code(tank, "void SideQuestTank_End(");
		for (const gone of [blow, end]) {
			expect(gone).toContain("SideQuestTank_Remove(s_iSqTankTracks[0])");
			expect(gone).toContain("SideQuestTank_Remove(s_iSqTankTracks[1])");
		}
	});
});
