// The Golden and Ice skins share one body per class (titantf/titan#1659): skin 8 of it is ice, all others are gold.
// The plugin (titan-cosmetics/skin_statue.sp), the builder and the files the servers fetch must agree on both.
// `bun run game:test`.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "..", "..");
const read = (path: string): string =>
	readFileSync(join(ROOT, path), "utf8").replaceAll("\r\n", "\n");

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
/** Not compressed. The builder's workflow holds the download itself to 8.5 MB. */
const MAX_BYTES = 17_500_000;
/** The bodies of the one skin each, before #1659. */
const OLD_BODIES = /^models\/titan\/(?:gold2|ice2)\//u;
const BUILDER_ICE = /^ICE_SKIN = (\d+)/mu;
const PLUGIN_ICE = /^#define STATUE_ICE_SKIN (\d+)/mu;

describe("one body for Golden and Ice (#1659)", () => {
	const plugin = read(
		"game/tf/addons/sourcemod/scripting/titan-cosmetics/skin_statue.sp"
	);
	const files = read("game/server/golden-files.txt")
		.split("\n")
		.map((line) => line.split("\t"));

	test("the plugin asks for the skin that the builder makes ice", () => {
		const built = BUILDER_ICE.exec(read("scripts/game/golden-models.py"))?.[1];
		expect(built).toBeDefined();
		expect(PLUGIN_ICE.exec(plugin)?.[1]).toBe(built);
	});

	test("the servers fetch all nine bodies and both materials, once", () => {
		const bodies = files.filter((row) =>
			row[2]?.startsWith("models/titan/statue/")
		);
		const wanted = CLASSES.flatMap((name) =>
			PARTS.map((part) => `models/titan/statue/${name}${part}`)
		);
		expect(bodies.map((row) => row[2] ?? "").sort()).toEqual(wanted.sort());
		expect(bodies.reduce((sum, row) => sum + Number(row[1]), 0)).toBeLessThan(
			MAX_BYTES
		);
		const offered = files.map((row) => row[2]);
		expect(offered).toContain("materials/models/titan/gold2/gold2.vmt");
		expect(offered).toContain("materials/models/titan/ice2/ice2.vmt");
		expect(offered.filter((path) => OLD_BODIES.test(path ?? ""))).toEqual([]);
	});
});
