// The Amplifier after a carry (titantf/titan#1709). MvM finishes a carried
// building at once and leaves m_flPercentageConstructed at 0, so only
// m_bBuilding says that it is built. Source pins. `bun run game:test`.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const PLUGINS = join(import.meta.dir, "..", "..", "game", "server", "plugins");
const read = (...path: string[]) =>
	readFileSync(join(PLUGINS, ...path), "utf8").replaceAll("\r\n", "\n");
const source = read("Amplifier.sp");
const menu = read("Amplifier", "menu.sp");
const account = read("Amplifier", "account.sp");

const body = (start: string, text = source) => {
	const from = text.indexOf(start);
	expect(from).toBeGreaterThan(-1);
	return text.slice(from, text.indexOf("\n}\n", from));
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

	test("no join waits for its model: only players who have the files see it (#1690)", () => {
		expect(source + read("Amplifier", "content.sp")).not.toContain(
			"AddFileToDownloadsTable"
		);
		const look = body("void Look(");
		expect(look).toContain("if (Titan_AllHaveLauncherFiles())");
		expect(look).toContain("building ? STOCK_NEW : STOCK_MDL");
		for (const at of ["void OnBuilt(", "Action Timer_Finish("]) {
			expect(body(`public ${at}`)).toContain("Look(ent);");
		}
		expect(body("public Action Timer_Amps(")).toContain("Look(amp);");
	});

	test("the choice of !amp follows the account (#1828)", () => {
		expect(account).toContain('#define AMP_SETTING "amplifier"');
		const pick = body("public int Panel_Choice(", menu);
		expect(pick.split("Account_Save(client);")).toHaveLength(3);
		// Loaded by a map config after the players joined, and at a load or change.
		expect(body("public void OnPluginStart(")).toContain("Account_Read(c);");
		for (const forward of ["OnPlayerLoaded", "OnPlayerSectionUpdated"]) {
			expect(body(`public void TitanAPI_${forward}(`, account)).toContain(
				"Account_Read(client);"
			);
		}
		// Without titan-api the plugin still loads.
		expect(source.indexOf("#undef REQUIRE_EXTENSIONS")).toBeLessThan(
			source.indexOf("#include <titan/api>")
		);
	});
});
