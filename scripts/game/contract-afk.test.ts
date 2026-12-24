// AFK players in team contracts (#1957): every contract that gives a player a
// role asks the one shared check (titan-missions/sidequest-afk.sp). Source
// pins; the rules are tested in tests/test-titan-missions-sq-afk.sp.
// `bun run game:test`.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const MISSIONS = join(
	import.meta.dir,
	"..",
	"..",
	"game/tf/addons/sourcemod/scripting/titan-missions"
);
const read = (name: string) =>
	readFileSync(join(MISSIONS, `${name}.sp`), "utf8").replaceAll("\r\n", "\n");

describe("AFK players in team contracts (#1957)", () => {
	test("no contract picks an AFK player for a role", () => {
		expect(read("sidequest-king")).toContain(
			"SideQuestRole_Pick(team, 0, true)"
		);
		expect(read("sidequest-target")).toContain(
			"SideQuestRole_Pick(team, skip, true)"
		);
		for (const name of [
			"sidequest-wanted",
			"sidequest-laststand",
			"sidequest-supply",
		]) {
			expect(read(name)).toContain("SideQuestRole_Rank(client)");
		}
		expect(read("sidequest-duel")).toContain("SideQuestLastStand_Candidates(");
		expect(read("sidequest-heist")).toContain("TitanAfk_Is(client)");
		expect(read("sidequest-afk")).toContain("TitanAfk_Is(client)");
	});

	test("a holder who goes AFK gives the role up", () => {
		for (const name of [
			"sidequest-king",
			"sidequest-target",
			"sidequest-wanted",
			"sidequest-laststand",
			"sidequest-duel-tick",
			"sidequest-supply",
			"sidequest-heist",
		]) {
			expect(read(name)).toContain("SideQuestRole_Leaves(");
		}
	});

	test("a team that is all AFK starts no contract and loses none", () => {
		const lifecycle = read("sidequest-lifecycle");
		expect(lifecycle).toContain("!SideQuestRole_AllAfk(false, why, maxlen)");
		expect(lifecycle).toContain("SideQuestRole_AllAfk(true, why, sizeof(why))");
		expect(lifecycle).toContain("SideQuest_Finish(SQ_RESULT_OFF, why, false);");
	});
});
