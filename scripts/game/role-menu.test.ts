// !skins has the role filters of !pets (titantf/titan#1683): both plugins take
// the groups, their wording and the marks from one include, titan/rolemenu.inc.
// `bun run game:test`.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "..", "..");
const read = (rel: string) =>
	readFileSync(join(ROOT, rel), "utf8").replaceAll("\r\n", "\n");

const SCRIPTING = "game/tf/addons/sourcemod/scripting";
const SHARED = read(`${SCRIPTING}/include/titan/rolemenu.inc`);
const SKINS = read(`${SCRIPTING}/titan-cosmetics/skin_menu.sp`);
const PETS = ["", "/access", "/menus"]
	.map((file) => read(`game/server/plugins/pets_tf2${file}.sp`))
	.join("\n");

describe("the role filters of !pets and !skins (#1683)", () => {
	test("the groups, in order and wording, are in the shared include only", () => {
		expect(SHARED).toContain('{ "Free", "Titan+", "Staff" }');
		for (const plugin of [PETS, SKINS]) {
			expect(plugin).not.toContain("char g_GroupName[");
			expect(plugin).not.toContain("enum { GROUP_FREE");
		}
		expect(PETS).toContain("#include <titan/rolemenu>");
		expect(read(`${SCRIPTING}/titan-cosmetics.sp`)).toContain(
			"#include <titan/rolemenu>"
		);
	});

	test("both menus use the shared rows, labels and answer", () => {
		for (const [plugin, things, thing] of [
			[PETS, "Pets", "pet"],
			[SKINS, "Skins", "skin"],
		] as const) {
			expect(plugin).toContain(`RoleMenu_AddGroups(menu, "${things}", count);`);
			expect(plugin).toContain(`group, "${things}");`);
			expect(plugin).toContain("RoleMenu_Label(");
			expect(plugin).toMatch(new RegExp(`RoleMenu_Refuse\\(.*"${thing}", `));
		}
	});

	test("a locked skin is refused before it is saved, and the last list is kept", () => {
		const list = SKINS.slice(SKINS.indexOf("public int Menu_SkinList("));
		expect(list.indexOf("if (Skin_Allowed(client, group))")).toBeGreaterThan(
			-1
		);
		expect(list.indexOf("if (Skin_Allowed(client, group))")).toBeLessThan(
			list.indexOf("Skin_Set(client, model, name);")
		);
		expect(SKINS).toContain('new Cookie("titan_skins_list"');
	});

	test("every skin name keeps its mark on one line", () => {
		// TITAN_MENU_WIDTH is the visible characters of a line.
		expect(SKINS).toContain("allowed, equipped, TITAN_MENU_WIDTH);");
		expect(SHARED).toContain(
			"TitanMenu_Fit(text, sizeof text, name, width - marked);"
		);
	});
});
