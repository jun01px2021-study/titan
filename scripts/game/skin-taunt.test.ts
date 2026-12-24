// The prop of a taunt under a Golden, Ice or Silver skin (game/tf/addons/sourcemod/
// scripting/titan-cosmetics/skin_taunt.sp, issue #1572): tinted, never copied, so
// there are no two props; as the game made it again when the skin goes.
// `bun run game:test`.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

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
const TAUNT = read("titan-cosmetics", "skin_taunt.sp");
const WEAPONS = read("titan-cosmetics", "skin_weapons.sp");

/** The text of a function, up to the brace that closes it at column 0. */
function body(source: string, signature: string): string {
	const start = source.indexOf(signature);
	const end = source.indexOf("\n}", start);
	if (start < 0 || end < 0) {
		throw new Error(`missing ${signature}`);
	}
	return source.slice(start, end);
}

describe("skins cover the props of taunts (#1572)", () => {
	test("a prop is tinted: no copy, no new entity, never hidden", () => {
		expect(body(TAUNT, "void SkinTaunt_Put(")).toContain(
			"SkinCopy_Tint(prop, kind);"
		);
		expect(TAUNT).not.toContain("SkinCopy_Make(");
		expect(TAUNT).not.toContain("CreateEntityByName(");
		expect(TAUNT).not.toContain("m_fEffects");
	});

	test("it follows Skin Covers Weapons and goes with the skin", () => {
		expect(body(TAUNT, "public void Frame_SkinTauntProp(")).toContain(
			"if (SkinWeapons_Covers(owner))"
		);
		expect(body(WEAPONS, "bool SkinWeapons_Covers(")).toContain(
			"!s_bOff[client] && SkinWeapons_Dressed(client)"
		);
		expect(body(WEAPONS, "void SkinWeapons_Put(")).toContain(
			"SkinTaunt_Put(client, kind);"
		);
		expect(body(WEAPONS, "void SkinWeapons_Remove(")).toContain(
			"SkinTaunt_Remove(client);"
		);
	});

	test("only the prop of a taunt item is taken, not an outline of another plugin", () => {
		const frame = body(TAUNT, "public void Frame_SkinTauntProp(");
		expect(frame).toContain('"m_hMoveParent") != -1');
		expect(frame).toContain("SKIN_TAUNT_DIR");
		expect(frame).toContain("!SkinTaunt_Is(client)");
	});

	test("a weapon that is gold by itself has the tint while it is a prop", () => {
		const frame = body(WEAPONS, "public void Frame_SkinWeaponsTaunt(");
		expect(frame).toContain("SkinWeapons_IsOwnGold(weapon)");
		expect(frame).toContain("SkinCopy_Tint(weapon, kind);");
		expect(frame).toContain(
			"SetEntityRenderColor(weapon, 255, 255, 255, 255);"
		);
	});
});
