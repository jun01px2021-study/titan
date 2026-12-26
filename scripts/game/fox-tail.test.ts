// The Fox Tail of !skins (#368): the site, the plugin and the servers name the
// same skin and the same files, and its material has no paint tint, which drew
// the old tail black. `bun run game:test`.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { SKIN_FOX_TAIL } from "../../packages/game-contract/src/domains/presentation-gamemodes/cosmetic-options";

const ROOT = join(import.meta.dir, "..", "..");
const read = (rel: string) =>
	readFileSync(join(ROOT, rel), "utf8").replaceAll("\r\n", "\n");
const plugin = (file: string) =>
	read(`game/tf/addons/sourcemod/scripting/titan-cosmetics/${file}`);
const FILE_ROW =
	/^[0-9a-f]{40}\t[1-9]\d*\t(?:materials\/)?models\/titan\/fox_tail\/fox_tail\.[a-z0-9.]+$/;
const OFFERED =
	/if \(SkinTail_Ready\(\)\)\s*\{\s*Skin_AddRow\(client, menu, current, SKIN_FOX_TAIL/;
const VMT = /\nVMT = """([\s\S]*?\n\})\n/;

describe("the Fox Tail", () => {
	const tail = plugin("skin_tail.sp");

	test("the plugin saves the value the server allows", () => {
		expect(plugin("skin.sp")).toContain(
			`#define SKIN_FOX_TAIL "${SKIN_FOX_TAIL}"`
		);
	});

	test("the servers fetch the files the plugin loads", () => {
		const rows = read("game/server/fox-tail-files.txt")
			.split("\n")
			.filter((line) => line && !line.startsWith("#"));
		for (const row of rows) {
			expect(row).toMatch(FILE_ROW);
		}
		expect(rows.map((row) => row.split("\t")[2])).toEqual([
			"materials/models/titan/fox_tail/fox_tail.vmt",
			"materials/models/titan/fox_tail/fox_tail.vtf",
			"models/titan/fox_tail/fox_tail.dx90.vtx",
			"models/titan/fox_tail/fox_tail.mdl",
			"models/titan/fox_tail/fox_tail.vvd",
		]);
		expect(tail).toContain('"models/titan/fox_tail/fox_tail.mdl"');
		expect(tail).toContain('"materials/models/titan/fox_tail"');
		expect(read("game/server/setup.sh")).toContain(
			'. "$G/server/setup-fox-tail.sh"'
		);
	});

	test("only a server that has the files offers it", () => {
		expect(plugin("skin_menu.sp")).toMatch(OFFERED);
	});

	test("the material takes no color from an item's paint", () => {
		const vmt = VMT.exec(read("scripts/game/fox-tail/paint.py"))?.[1] ?? "";
		expect(vmt).toContain('"$basetexture" "models/titan/fox_tail/fox_tail"');
		expect(vmt).not.toContain("$colortint_base");
		expect(vmt).not.toContain("ItemTintColor");
	});
});
