// The role filters of !skins (titantf/titan#1683): the groups, their wording and
// the marks are in one include, titan/rolemenu.inc. !pets had them too, until
// every pet became an item (#2012).
// `bun run game:test`.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "..", "..");
const read = (rel: string) =>
	readFileSync(join(ROOT, rel), "utf8").replaceAll("\r\n", "\n");

const REFUSE = /RoleMenu_Refuse\(.*"skin", /;
const SCRIPTING = "game/tf/addons/sourcemod/scripting";
const SHARED = read(`${SCRIPTING}/include/titan/rolemenu.inc`);
const SKINS = read(`${SCRIPTING}/titan-cosmetics/skin_menu.sp`);

describe("the role filters of !skins (#1683)", () => {
	test("the groups, in order and wording, are in the shared include only", () => {
		expect(SHARED).toContain('{ "Free", "Titan+", "Staff" }');
		expect(SKINS).not.toContain("char g_GroupName[");
		expect(SKINS).not.toContain("enum { GROUP_FREE");
		expect(read(`${SCRIPTING}/titan-cosmetics.sp`)).toContain(
			"#include <titan/rolemenu>"
		);
	});

	test("the menu uses the shared rows, labels and answer", () => {
		expect(SKINS).toContain('RoleMenu_AddGroups(menu, "Skins", count);');
		expect(SKINS).toContain('group, "Skins");');
		expect(SKINS).toContain("RoleMenu_Label(");
		expect(SKINS).toMatch(REFUSE);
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
