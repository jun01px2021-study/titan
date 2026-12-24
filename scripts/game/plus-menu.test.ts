// The Titan+ menu (!plus, titan-plus/menu.sp, #104): titan-plus owns the
// command, the page of the website keeps !donate, every row does something and
// every line fits a menu.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { allCommands } from "./docs-gen";

const ROOT = join(import.meta.dir, "..", "..");
const MENU = "game/tf/addons/sourcemod/scripting/titan-plus/menu.sp";
const ROW_RE =
	/(?:menu\.AddItem\(|PlusMenu_Add(?:Row|Color)\(menu, )"(?<info>\w+)"/gu;
const HANDLED_RE = /StrEqual\(info, "(?<info>\w+)"\)/gu;
const COMMAND_RE = /PlusMenu_AddCommand\(menu, "(?<name>sm_\w+)"/gu;
const OFFER_RE = /g_sPlusOffer\[\] =(?<lines>[^;]+);/u;
const LINE_RE = /"(?<text>[^"]+)"/gu;
const NEWLINE_RE = /\\n$/u;
/** TITAN_MENU_WIDTH of include/titan/menu.inc. */
const MENU_WIDTH = 32;
/** A ported plugin the docs do not list (NOT_IN_DOCS of help-keys.test.ts). */
const NOT_IN_DOCS = new Set(["sm_pets"]);

const source = readFileSync(join(ROOT, MENU), "utf8");
const commands = allCommands();
const owners = (name: string) =>
	commands.filter((c) => c.names.includes(name)).map((c) => c.plugin);
const all = (re: RegExp, group: string) =>
	[...source.matchAll(re)].map((m) => m.groups?.[group] ?? "");

describe("the Titan+ menu", () => {
	test("titan-plus answers !plus, and !donate opens the page", () => {
		expect(owners("sm_plus")).toEqual(["titan-plus"]);
		expect(owners("sm_tplus")).toEqual(["titan-plus"]);
		expect(owners("sm_donate")).toEqual(["titan-players"]);
	});

	test("has a row for each setting and the page, and each row is handled", () => {
		const rows = [...new Set(all(ROW_RE, "info"))].toSorted();
		expect(rows).toEqual([
			"hudcolor",
			"lost",
			"prefixcolor",
			"tag",
			"tagcolor",
			"trail",
			"trailcolor",
			"web",
		]);
		expect(all(HANDLED_RE, "info").toSorted()).toEqual(rows);
	});

	test("the rows of other plugins name commands that exist", () => {
		const names = all(COMMAND_RE, "name");
		expect(names.length).toBeGreaterThan(0);
		expect(
			names.filter(
				(name) => !NOT_IN_DOCS.has(name) && owners(name).length === 0
			)
		).toEqual([]);
	});

	test("every line of the offer fits a menu", () => {
		const offer = source.match(OFFER_RE)?.groups?.lines ?? "";
		const lines = [...offer.matchAll(LINE_RE)].map((m) =>
			(m.groups?.text ?? "").replace(NEWLINE_RE, "")
		);
		expect(lines.length).toBeGreaterThan(0);
		expect(lines.filter((line) => line.length > MENU_WIDTH)).toEqual([]);
	});
});
