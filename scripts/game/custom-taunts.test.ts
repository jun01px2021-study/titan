// Custom taunts (#1696): titan-cosmetics plays the taunts that the shop sells, so
// its table (titan-cosmetics/custom_taunts_rows.sp) is the list of
// @hype/contracts, and every server fetches their models.
// `bun run game:test`.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { TAUNT_ITEM_TYPE } from "../../packages/contracts/src/taunt-type";
import { TAUNTS } from "../../packages/contracts/src/taunts";

const GAME = join(import.meta.dir, "..", "..", "game");
const read = (rel: string) =>
	readFileSync(join(GAME, rel), "utf8").replaceAll("\r\n", "\n");
const plugin = (file: string) =>
	read(`tf/addons/sourcemod/scripting/titan-cosmetics/${file}`);
// A row can hold "{class}", so the table ends at the first line with "};".
const ROWS = /s_sTauntRows\[\]\[\] =\n\{\n([\s\S]*?)\n\};/;
const FILE_ROW =
	/^[0-9a-f]{40}\t[1-9]\d*\tmodels\/titan\/taunts\/[a-z0-9_]+\.(?:mdl|vvd|dx90\.vtx)$/;

describe("custom taunts in the plugin", () => {
	const data = plugin("custom_taunts_rows.sp");
	const main = plugin("custom_taunts.sp");

	test("the same slugs, names, classes and models as the shop items", () => {
		const rows = ROWS.exec(data)?.[1] ?? "";
		expect([...rows.matchAll(/"(.+)"/g)].map((match) => match[1])).toEqual(
			TAUNTS.map((t) => `${t.slug}|${t.name}|${t.classes.join(",")}|${t.model}`)
		);
	});

	test("every taunt fits the plugin's buffers and has its command", () => {
		const size = (name: string) =>
			Number(new RegExp(`#define ${name} (\\d+)`).exec(data)?.[1]);
		expect(TAUNTS.length).toBeLessThanOrEqual(size("CT_MAX"));
		for (const { name, slug } of TAUNTS) {
			expect(slug.length).toBeLessThan(size("CT_SLUG_LEN"));
			expect(name.length).toBeLessThan(size("CT_NAME_LEN"));
			expect(main).toContain(`RegConsoleCmd("sm_${slug}"`);
		}
	});

	test("without the item, no line sells the taunt", () => {
		expect(main).not.toContain("It costs");
		expect(main).not.toContain("to buy it.");
		expect(main).not.toContain("!shop");
	});

	test("asks for the item type of the shop", () => {
		expect(plugin("custom_taunts_owned.sp")).toContain(
			`#define CT_ITEM_TYPE "${TAUNT_ITEM_TYPE}"`
		);
	});

	test("the servers fetch every model, and nothing else", () => {
		const rows = read("server/taunt-files.txt")
			.split("\n")
			.filter((line) => line && !line.startsWith("#"));
		for (const row of rows) {
			expect(row).toMatch(FILE_ROW);
		}
		expect(rows.map((row) => row.split("\t")[2])).toEqual(
			TAUNTS.flatMap(({ classes, model }) =>
				classes.flatMap((cls) =>
					[".dx90.vtx", ".mdl", ".vvd"].map((part) =>
						model.replace("{class}", cls).replace(".mdl", part)
					)
				)
			)
		);
		expect(read("server/setup.sh")).toContain('. "$G/server/setup-taunts.sh"');
	});
});
