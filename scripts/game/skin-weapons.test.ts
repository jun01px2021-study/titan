// Golden and Ice skins cover weapons (game/tf/addons/sourcemod/scripting/
// titan-cosmetics/skin_weapons.sp and skin_copy.sp, issue #1549): the switch is
// a saved setting that is on by default; a weapon is never hidden and a weapon
// switch makes no new entity; the gold comes off at a disguise, a cloak, a
// death, a loadout change and the map end. `bun run game:test`.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PLAYER_SETTINGS } from "../../packages/contracts/src/player-settings";

const SETTING_ROW = /\{ "skinWeapons", "Skin Covers Weapons", .*\},/u;
const HIDDEN_END =
	/if \(Titan_IsHidden\(client\)\)\s*\{\s*SkinCopy_RemoveFor\(client, SKIN_END_HIDE\);/u;
const TAUNT_END =
	/if \(!added\)\s*\{\s*SkinCopy_RemoveFor\(client, SKIN_END_TAUNT\);/u;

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
const APPLY = read("titan-cosmetics", "skin_apply.sp");
const GLOBALS = read("titan-cosmetics", "globals.sp");
const MENU = read("titan-cosmetics", "skin_menu.sp");
const SKIN = read("titan-cosmetics", "skin.sp");
const STATUE = read("titan-cosmetics", "skin_statue.sp");
const WEAPONS = read("titan-cosmetics", "skin_weapons.sp");
const STOCK = read("titan-cosmetics", "skin_stock.sp");
const COPY = read("titan-cosmetics", "skin_copy.sp");
const COVERS = read("titan-cosmetics", "skin_covers.sp");

/** The text of a function, up to the brace that closes it at column 0. */
function body(source: string, signature: string): string {
	const start = source.indexOf(signature);
	const end = source.indexOf("\n}", start);
	if (start < 0 || end < 0) {
		throw new Error(`missing ${signature}`);
	}
	return source.slice(start, end);
}

describe("skin covers weapons (#1549)", () => {
	test("the switch is a saved setting, on by default, and a row in !skins", () => {
		const setting = PLAYER_SETTINGS.find((row) => row.key === "skinWeapons");
		expect(setting?.default).toBe(true);
		expect(read("include", "titan", "settings.inc")).toMatch(SETTING_ROW);
		expect(body(WEAPONS, "void SkinWeapons_Load(")).toContain(
			'TitanAPI_GetSetting(client, "skinWeapons", value) && value == 0'
		);
		expect(body(WEAPONS, "void SkinWeapons_Toggle(")).toContain(
			'TitanAPI_SetSetting(client, "skinWeapons",'
		);
		expect(body(MENU, "void Skin_Menu(")).toContain(
			"menu.AddItem(SKIN_WEAPONS_ROW,"
		);
		expect(body(MENU, "public int Menu_Skins(")).toContain(
			"SkinWeapons_Toggle(client)"
		);
	});

	test("a weapon is never hidden: it draws the first person view", () => {
		expect(WEAPONS).not.toContain("SKIN_COPY_HIDE");
		expect(WEAPONS).not.toContain("RENDER_TRANSCOLOR");
	});

	test("a copy is not tinted: a tint darkens the gold metal", () => {
		const make = body(
			read("titan-cosmetics", "skin_copy.sp"),
			"int SkinCopy_Make("
		);
		expect(make).not.toContain("SkinCopy_Tint(");
		expect(make).toContain("SetEntityRenderColor(copy, 255, 255, 255, 255)");
	});

	test("a weapon switch points the same copy at the next weapon", () => {
		const aim = body(WEAPONS, "static int SkinWeapons_Aim(");
		const reuse = aim.indexOf("SkinCopy_Retarget(");
		expect(reuse).toBeGreaterThan(0);
		expect(aim.indexOf("SkinCopy_Make(")).toBeGreaterThan(reuse);
		expect(aim).toContain('"m_hWeaponAssociatedWith", weapon');
	});

	test("a weapon whose parts move keeps the tint: no second shape shows", () => {
		const fits = body(WEAPONS, "static bool SkinWeapons_Fits(");
		for (const name of [
			"tf_weapon_minigun",
			"tf_weapon_rocketlauncher_fireball",
			"tf_weapon_grenadelauncher",
			"tf_weapon_bonesaw",
			"tf_weapon_stickbomb",
		]) {
			expect(fits).toContain(`"${name}"`);
		}
		const cover = body(WEAPONS, "static void SkinWeapons_Cover(");
		expect(cover).toContain("SkinWeapons_Bare(client, weapon, model");
		expect(cover).toContain("SkinWeapons_Look(weapon, model, shown)");
		expect(body(WEAPONS, "static int SkinWeapons_Look(")).toContain(
			"!SkinWeapons_Fits(weapon)"
		);
		const bare = body(WEAPONS, "static void SkinWeapons_Bare(");
		expect(bare).toContain("SkinWeapons_Stowed(client)");
		expect(bare).toContain("SKIN_EF_NODRAW) != 0");
		// The check follows the same rule, so it says why there is no gold.
		expect(body(WEAPONS, "bool SkinWeapons_Shows(")).toContain(
			"SkinWeapons_Bare(client, weapon, model"
		);
		expect(body(WEAPONS, "static int SkinWeapons_Aim(")).toContain(
			"SkinCopy_Show(copy, false)"
		);
	});

	test("copies end with the skin, a disguise or cloak, death, loadout and map", () => {
		expect(GLOBALS).toContain(
			"#define SKIN_END_ALWAYS (SKIN_END_SKIN | SKIN_END_HIDE | SKIN_END_DEATH | SKIN_END_LOADOUT)"
		);
		expect(WEAPONS).toContain("(SKIN_END_ALWAYS | SKIN_END_SWITCH)");
		const condition = body(APPLY, "void SkinApply_OnCondition(");
		expect(condition).toMatch(HIDDEN_END);
		expect(condition).toMatch(TAUNT_END);
		expect(body(STATUE, "void SkinStatue_Remove(")).toContain("SKIN_END_SKIN");
		expect(body(STATUE, "void SkinStatue_OnDeath(")).toContain(
			"SKIN_END_DEATH"
		);
		expect(body(SKIN, "void Skin_OnInventory(")).toContain("SKIN_END_LOADOUT");
		expect(body(MAIN, "public void OnMapEnd(")).toContain(
			"SkinCopy_OnMapEnd()"
		);
		expect(body(MAIN, "public void OnEntityDestroyed(")).toContain(
			"SkinCopy_OnDestroyed(entity)"
		);
	});

	test("sm_golden_check and sm_ice_check log the weapon, on and off", () => {
		expect(body(STATUE, "public Action Timer_SkinStatueWatch(")).toContain(
			"SkinWeapons_Shows("
		);
		expect(body(STATUE, "public Action Timer_SkinStatueCheckOff(")).toContain(
			"SkinWeapons_Clean("
		);
	});
});

describe("TF2's own gold on weapons (#1659)", () => {
	test("it is on, and a server switch turns it off", () => {
		expect(STOCK).toContain('CreateConVar("titan_gold_stock", "1"');
		expect(body(MAIN, "public void OnPluginStart(")).toContain(
			"SkinStock_Init();"
		);
		expect(body(WEAPONS, "static int SkinWeapons_Look(")).toContain(
			"if (SkinStock_On())"
		);
	});

	test("a server without tf2attributes shows the tint, not the wrench metal", () => {
		expect(body(STOCK, "bool SkinStock_On(")).not.toContain("g_bAttrib");
		expect(body(STOCK, "int SkinStock_Item(")).toContain("if (!g_bAttrib ||");
	});

	test("the copy is the Australium item in its gold style; the real weapon keeps its item", () => {
		expect(body(COPY, "int SkinCopy_Make(")).toContain(
			"TF2Attrib_SetByDefIndex(copy, SKIN_ATTRIB_STYLE, SKIN_STOCK_STYLE)"
		);
		expect(STOCK).toContain("#define SKIN_ATTRIB_STYLE 542");
		expect(WEAPONS).not.toContain("TF2Attrib_");
		for (const source of [WEAPONS, STOCK]) {
			expect(source).not.toContain(
				'SetEntProp(weapon, Prop_Send, "m_iItemDefinitionIndex"'
			);
		}
	});

	test("the copy has no link to the weapon: the game would take the weapon's skin", () => {
		expect(body(WEAPONS, "static int SkinWeapons_Aim(")).toContain(
			"(flags & SKIN_COPY_STOCK) == 0 && GetEntPropEnt("
		);
		expect(body(COPY, "bool SkinCopy_DrawsStock(")).toContain(
			'"m_hWeaponAssociatedWith") != -1'
		);
	});

	test("hats get the gold tint and no wrench metal while it is on", () => {
		const dress = body(COVERS, "static void SkinCovers_Dress(");
		const tint = dress.indexOf("SkinCovers_TintOnly(kind)");
		expect(tint).toBeGreaterThan(0);
		expect(dress.indexOf("SkinCopy_Make(")).toBeGreaterThan(tint);
	});

	test("sm_golden_check logs the item, the style and the model", () => {
		expect(body(WEAPONS, "bool SkinWeapons_Shows(")).toContain(
			"as item %d style 1 on %s"
		);
	});
});
