// The Silver skin (titantf/titan#1677): the Golden skin's bodies in a neutral
// material, hats and weapons in two war paints of TF2 (titan-cosmetics/
// skin_statue.sp, skin_paint.sp). `bun run game:test`.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "..", "..");
const read = (path: string): string =>
	readFileSync(join(ROOT, path), "utf8").replaceAll("\r\n", "\n");
const cosmetics = (name: string): string =>
	read(`game/tf/addons/sourcemod/scripting/titan-cosmetics/${name}`);

/** Not compressed; 6.7 MB to download, once for every player. */
const MAX_BYTES = 17_500_000;
const CLASSES = [
	"scout",
	"soldier",
	"pyro",
	"demo",
	"medic",
	"heavy",
	"sniper",
	"spy",
	"engineer",
];
const PARTS = [".mdl", ".vvd", ".dx90.vtx", ".phy"];
const VMT = /SILVER_VMT = """([\s\S]*?)"""/u;
const TRIPLE = /"\[([\d.]+) ([\d.]+) ([\d.]+)\]"/gu;
const GOLD_MODELS = /s_sPaintModel\[\]\[\] = \{([^}]*)\}/u;
const SILVER_MODELS = /s_sSilverModel\[\]\[\] = \{([^}]*)\}/u;
const SILVER_ITEMS = /s_iSilverItem\[[^=]*= \{([^}]*)\}/u;
const COMMA = /,\s*/u;

/** The text of a function, up to the brace that closes it at column 0. */
function body(source: string, signature: string): string {
	const start = source.indexOf(signature);
	const end = source.indexOf("\n}", start);
	if (start < 0 || end < 0) {
		throw new Error(`missing ${signature}`);
	}
	return source.slice(start, end);
}

const rows = (source: string, pattern: RegExp): string[] =>
	(pattern.exec(source)?.[1] ?? "")
		.split(COMMA)
		.map((row) => row.trim())
		.filter((row) => row !== "");

describe("the Silver skin (#1677)", () => {
	const statue = cosmetics("skin_statue.sp");
	const paint = cosmetics("skin_paint.sp");
	const weapons = cosmetics("skin_weapons.sp");
	const builder = read("scripts/game/golden-models.py");
	const vmt = VMT.exec(builder)?.[1] ?? "";

	test("the plugin and the website have the same name for it", () => {
		const skin = cosmetics("skin.sp");
		expect(skin).toContain('#define SKIN_SILVER "Silver"');
		expect(skin).toContain("{ SKIN_GOLDEN, SKIN_ICE, SKIN_SILVER };");
		expect(
			read(
				"packages/game-contract/src/domains/presentation-gamemodes/cosmetic-options.ts"
			)
		).toContain('export const SKIN_SILVER = "Silver";');
	});

	test("the servers fetch all nine bodies and the material, and no more", () => {
		const files = read("game/server/golden-files.txt")
			.split("\n")
			.map((line) => line.split("\t"))
			.filter((row) => row[2]?.includes("/titan/silver/"));
		const wanted = CLASSES.flatMap((name) =>
			PARTS.map((part) => `models/titan/silver/${name}${part}`)
		);
		wanted.push("materials/models/titan/silver/silver.vmt");
		expect(files.map((row) => row[2] ?? "").sort()).toEqual(wanted.sort());
		const bytes = files.reduce((sum, row) => sum + Number(row[1]), 0);
		expect(bytes).toBeLessThan(MAX_BYTES);
		const material = files.find((row) => row[2]?.endsWith(".vmt"));
		expect(material?.[1]).toBe(String(vmt.length));
		expect(statue).toContain('"models/titan/silver/"');
		expect(statue).toContain('"materials/models/titan/silver/silver.vmt"');
	});

	test("the material is grey and on TF2's own textures", () => {
		// All but $phongfresnelranges, which is no colour.
		const colours = [...vmt.matchAll(TRIPLE)].filter(
			(match) => match[0] !== '"[.25 1 4]"'
		);
		expect(colours).toHaveLength(3);
		for (const colour of colours) {
			const parts = colour.slice(1).map(Number);
			expect(Math.max(...parts) / Math.min(...parts)).toBeLessThan(1.15);
		}
		expect(vmt).toContain('"$basetexture" "vgui/white"');
		expect(vmt).toContain('"$envmap" "cubemaps/cubemap_shapes002"');
		expect(vmt).not.toContain("gold");
	});

	test("the Australium models have an item of their own, once", () => {
		const models = rows(paint, SILVER_MODELS);
		const items = rows(paint, SILVER_ITEMS).map(Number);
		expect(models).toHaveLength(13);
		expect(items).toHaveLength(models.length);
		expect(items.every((item) => Number.isInteger(item) && item > 0)).toBe(
			true
		);
		expect(new Set(items).size).toBe(items.length);
		const golden = new Set(rows(paint, GOLD_MODELS));
		expect(models.filter((model) => golden.has(model))).toEqual([]);
	});

	test("first person keeps the paint: it is silver without a tint", () => {
		const first = body(weapons, "int SkinWeapons_First(");
		expect(first).toContain(
			"if (kind == STATUE_SILVER)\n\t{\n\t\treturn look;"
		);
		expect(body(weapons, "int SkinWeapons_Look(")).toContain(
			"return g_bAttrib ? SKIN_WEAPON_PAINT + SkinWeapons_Slot(weapon) : -1;"
		);
	});

	test("hats are covered, not only tinted", () => {
		const dress = body(
			cosmetics("skin_covers.sp"),
			"static void SkinCovers_Dress("
		);
		expect(dress).toContain("SKIN_COPY_HIDE | SKIN_COPY_PAINT | flags");
	});

	test("the two paints on the Knife can be told apart", () => {
		expect(paint).toContain("#define SKIN_PAINT_GREY 254");
		expect(body(paint, "int SkinPaint_Kit(")).toContain(
			"alpha == SKIN_PAINT_GREY ? SKIN_PAINT_KIT_GREY : SKIN_PAINT_KIT_STEEL"
		);
	});

	test("a fake death leaves the silver body too", () => {
		expect(body(statue, "void SkinStatue_OnDeath(")).toContain(
			"SkinStatue_FeignSilver(client);"
		);
		expect(body(statue, "static void SkinStatue_FeignSilver(")).toContain(
			"g_eSkinMode[client] = SkinMode_CustomModel;"
		);
	});
});
