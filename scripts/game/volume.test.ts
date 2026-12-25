// `!volume` / `!vol` (titantf/titan#738): titan-effects reads and writes the
// one synced `volume` setting (#668) that the website and the launcher use, so
// the three stay in step. Source pins. `bun run game:test`.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const SETTING_ROW =
	/\{ "volume", "Volume", \d+, TitanSetting_Integer, [^}]*\}/u;
const VOLUME_MIN = /#define VOLUME_MIN 0\b/u;
const VOLUME_MAX = /#define VOLUME_MAX 100\b/u;
const REFERENCE_LINE = /^!volume <percent 0-100>\|!vol\|/mu;

const ROOT = join(import.meta.dir, "..", "..");
const SCRIPTING = join(ROOT, "game", "tf", "addons", "sourcemod", "scripting");
const read = (rel: string) => readFileSync(join(SCRIPTING, rel), "utf8");
const VOLUME = read("titan-effects/volume.sp");
const PLUGIN = read("titan-effects.sp");
const CACHE = read("titan-effects/cache.sp");
const SETTINGS = read("include/titan/settings.inc");
const COMMANDS = readFileSync(
	join(ROOT, "docs", "game", "server-commands.txt"),
	"utf8"
);

describe("!volume (#738)", () => {
	test("registers sm_volume and sm_vol in titan-effects", () => {
		expect(PLUGIN).toContain('#include "titan-effects/volume.sp"');
		expect(PLUGIN).toContain("Volume_Init();");
		expect(VOLUME).toContain('RegConsoleCmd("sm_volume", Command_Volume,');
		expect(VOLUME).toContain('RegConsoleCmd("sm_vol", Command_Volume,');
	});

	test("writes the synced `volume` setting and applies it at once", () => {
		expect(VOLUME).toContain('TitanAPI_SetSetting(client, "volume", percent)');
		expect(VOLUME).toContain(
			"g_Settings[client].volume = float(percent) / 100.0;"
		);
		expect(CACHE).toContain(
			'g_Settings[client].volume = Cache_Volume(client, "volume");'
		);
		expect(CACHE).toContain("TitanAPI_GetSetting(client, key, volume)");
	});

	test("clamps to the registry's 0-100 range", () => {
		const row = SETTING_ROW.exec(SETTINGS)?.[0];
		expect(row).toBeDefined();
		const fields = (row ?? "").split(",").map((s) => s.trim());
		expect(fields[7]).toBe("0");
		expect(fields[8]).toBe("100");
		expect(VOLUME).toMatch(VOLUME_MIN);
		expect(VOLUME).toMatch(VOLUME_MAX);
	});

	test("answers with the titan.tf tag, the current value and a usage line", () => {
		expect(VOLUME).toContain(
			'"%s Volume: \\x0764E765%d%%\\x07FFFFFF. Change it with !volume <%d-%d>."'
		);
		expect(VOLUME).toContain('"%s Usage: !volume <%d-%d>"');
		expect(VOLUME).not.toContain("[SM]");
	});

	test("is listed in the generated command reference", () => {
		expect(COMMANDS).toMatch(REFERENCE_LINE);
	});
});
