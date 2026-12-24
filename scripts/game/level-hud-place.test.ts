// The level HUD's position (titantf/titan#120): the settings `levelHudX` and
// `levelHudY` place it, !settings moves it and puts it back, and titan-hud
// starts from the same default as the shared list. Source pins: there is no
// SourcePawn VM in CI. `bun run game:test`.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { PLAYER_SETTINGS } from "../../packages/contracts/src/player-settings";

const DIR = join(import.meta.dir, "../../game/tf/addons/sourcemod/scripting");
const read = (path: string) => readFileSync(join(DIR, path), "utf8");
const level = read("titan-hud/level.sp");
const cache = read("titan-hud/cache.sp");
const place = read("titan-players/settings_place.sp");
const inc = read("include/titan/hud.inc");

const PLACE_DEFAULT = /#define LEVEL_HUD_PLACE\s+(?<percent>\d+)/u;
const HUD_PARAMS = /SetHudTextParams(?:Ex)?\((?<at>[^,]+, [^,]+),/gu;
const KEYS = ["levelHudX", "levelHudY"] as const;

describe("level HUD position (#120)", () => {
	test("both settings go from 0 to 100% and start where titan-hud does", () => {
		const start = PLACE_DEFAULT.exec(read("titan-hud/globals.sp"))?.groups;
		for (const key of KEYS) {
			expect(PLAYER_SETTINGS.find((row) => row.key === key)).toMatchObject({
				default: Number(start?.percent),
				max: 100,
				min: 0,
				type: "integer",
			});
			expect(read("include/titan/settings.inc")).toContain(`{ "${key}", `);
			expect(cache).toContain(`TitanAPI_GetSetting(client, "${key}", value)`);
		}
	});

	test("the level HUD is never drawn at a fixed place", () => {
		const places = [...level.matchAll(HUD_PARAMS)].map((m) => m.groups?.at);
		expect(places.length).toBeGreaterThan(0);
		expect([...new Set(places)]).toEqual(["x, y"]);
	});

	test("the menu saves both, has a reset and moves the HUD at once", () => {
		expect(read("titan-players/settings.sp")).toContain(
			"Settings_ShowPlace(client,"
		);
		expect(place).toContain('"reset", "Reset to Default"');
		for (const key of KEYS) {
			expect(place).toContain(`Setting_Set(client, "${key}", `);
		}
		// An older titan-hud has no such native.
		expect(place).toContain(
			'GetFeatureStatus(FeatureType_Native, "TitanHud_SetLevelPlace")'
		);
		expect(inc).toContain('MarkNativeAsOptional("TitanHud_SetLevelPlace")');
		expect(read("titan-hud.sp")).toContain(
			'CreateNative("TitanHud_SetLevelPlace", Native_SetLevelPlace)'
		);
	});
});
