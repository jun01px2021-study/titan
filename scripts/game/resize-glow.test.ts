// The Titan+ sizes and !glow follow the account (game/tf/addons/sourcemod/
// scripting/titan-cosmetics/resize.sp and glow.sp, issue #1376): they are in the
// one settings list, off until chosen, the numbers mean the same sizes in the
// list, the plugin and the server's own menu, and a value nobody knows is the
// normal size. `bun run game:test`.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PLAYER_SETTINGS } from "../../packages/contracts/src/player-settings";

const KEYS = ["bodySize", "headSize", "torsoSize", "handSize"];
const SCALES_ROW = /s_sSizes\[RESIZE_SIZES\]\[\] = \{([^}]*)\}/u;
const KEYS_ROW = /s_sSizeKeys\[RESIZE_PARTS\]\[\] = \{([^}]*)\}/u;
const MENU_ITEMS =
	/Cvars_SetString\("sm_resize_(?:head|hands|torso)?menuitems", "([^"]*)"\)/gu;
const QUOTED = /"([^"]*)"/gu;

const SCRIPTING = join(
	import.meta.dir,
	"..",
	"..",
	"game",
	"tf",
	"addons",
	"sourcemod",
	"scripting"
);
const read = (...path: string[]): string =>
	readFileSync(join(SCRIPTING, ...path), "utf8");
const MAIN = read("titan-cosmetics.sp");
const RESIZE = read("titan-cosmetics", "resize.sp");
const GLOW = read("titan-cosmetics", "glow.sp");
const CHOICES = read("titan-cosmetics", "choices.sp");
const SETTINGS_MENU = read("titan-players", "settings.sp");

const setting = (key: string) => PLAYER_SETTINGS.find((row) => row.key === key);
const quoted = (source: string, pattern: RegExp): string[] =>
	[...(pattern.exec(source)?.[1] ?? "").matchAll(QUOTED)].map(
		([, text]) => text ?? ""
	);

/** The text of a function, up to the brace that closes it at column 0. */
function body(source: string, signature: string): string {
	const start = source.indexOf(signature);
	const end = source.indexOf("\n}", start);
	if (start < 0 || end < 0) {
		throw new Error(`missing ${signature}`);
	}
	return source.slice(start, end);
}

describe("sizes and glow on the account (#1376)", () => {
	test("they are settings: sizes for Titan+, the glow for everyone, off by default", () => {
		for (const key of KEYS) {
			expect(setting(key)).toMatchObject({
				access: "plus",
				default: 0,
				section: "items",
			});
		}
		expect(setting("glow")).toMatchObject({
			access: "everyone",
			default: false,
			section: "items",
		});
	});

	test("a number is the same size in the list, the plugin and the server's menu", () => {
		const scales = quoted(RESIZE, SCALES_ROW);
		expect(quoted(RESIZE, KEYS_ROW)).toEqual(KEYS);
		const menus = [
			...read("titan-server", "cvars.sp").matchAll(MENU_ITEMS),
		].map(([, items]) => items);
		expect(menus).toHaveLength(KEYS.length);
		for (const key of KEYS) {
			const row = setting(key);
			const options = row?.type === "choice" ? row.options : [];
			expect(options.map(({ value }) => value)).toEqual(
				scales.map((_, index) => index)
			);
			const items = options
				.map(({ label }, index) => `${scales[index]}, ${label}`)
				.join("; ");
			for (const menu of menus) {
				expect(menu).toBe(items);
			}
		}
	});

	test("the plugin follows the account at a spawn, a change and every few seconds", () => {
		const spawn = body(MAIN, "public void Frame_SpawnChoices(");
		const change = body(MAIN, "public void TitanAPI_OnPlayerSectionUpdated(");
		const poll = body(CHOICES, "public Action Choices_Poll(");
		for (const name of ["Resize", "Glow"]) {
			expect(spawn).toContain(`${name}_Sync(client, true)`);
			expect(change).toContain(`${name}_Sync(client, false)`);
			expect(poll).toContain(`${name}_Sync(client, false)`);
			expect(body(MAIN, "public void OnClientDisconnect(")).toContain(
				`${name}_Reset(client)`
			);
		}
	});

	test("an unknown size is the normal one, and an API without the setting changes nothing", () => {
		const saved = body(RESIZE, "static bool Resize_Saved(");
		expect(saved).toContain("size < 0 || size >= RESIZE_SIZES");
		expect(saved).toContain("return false;");
		expect(body(GLOW, "void Glow_Sync(")).toContain(
			"!Choices_Get(client, GLOW_KEY, on)"
		);
		const open = body(RESIZE, "static Action Resize_Open(");
		expect(open).toContain("!Choices_TakesOver(client, s_sSizeKeys[part])");
		expect(open).toContain("return Plugin_Continue;");
	});

	test("nobody is resized without the right, in prop hunt or as the boss", () => {
		const sync = body(RESIZE, "void Resize_Sync(");
		expect(sync).toContain("!Resize_Allowed(client)");
		expect(sync).toContain("Cosmetics_NoSkinMode()");
		expect(sync).toContain("Cosmetics_BossMode()");
		expect(body(RESIZE, "static bool Resize_Allowed(")).toContain(
			'"sm_resizeme", ADMFLAG_CUSTOM6'
		);
	});

	test("one pick changes the player once: the state is set before the setting", () => {
		const pick = body(RESIZE, "static void Resize_OnPick(");
		expect(pick.indexOf("s_iSizeTried[client][part] = size")).toBeLessThan(
			pick.indexOf("TitanAPI_SetSetting(")
		);
		const glow = body(GLOW, "public Action Listener_Glow(");
		expect(glow.indexOf("s_bGlowGiven[client] = ")).toBeLessThan(
			glow.indexOf("TitanAPI_SetSetting(")
		);
	});

	test("!settings opens the same lists", () => {
		const open = body(SETTINGS_MENU, "static bool Settings_OpenChoice(");
		for (const key of KEYS) {
			expect(open).toContain(`StrEqual(key, "${key}")`);
		}
	});
});
