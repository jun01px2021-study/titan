// Where the effect of an Unusual title goes and which ones a chest gives
// (#1725), from the shape of each effect; and the committed plugin table and
// rows against those shapes.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import {
	UNUSUAL_EFFECTS,
	unusualGameSpec,
} from "../../packages/contracts/src/unusual-effect-list";
import type { UnusualEffect } from "./gen-unusuals";
import {
	parseShapes,
	renderEffectRows,
	renderTauntEffects,
	renderUnusualData,
	shapeOffset,
	shapeRolls,
	TAUNT_EFFECTS_PATH,
	UNUSUAL_DATA_PATH,
	UNUSUAL_SHAPES_PATHS,
	withoutShape,
} from "./unusual-rows";

const read = (path: string) =>
	readFileSync(join(import.meta.dir, "..", "..", path), "utf8");

const FLAT = { ground: 0, high: 0, low: 0, width: 66 };
const TALL = { ground: 0, high: 121, low: -3, width: 86 };
const HAT = { ground: 0, high: 21, low: 1, width: 12 };
const OFFSET_LINE = /^\t(?<offset>-?\d+\.0),? \/\/ (?<system>\w+)$/;

describe("shapeOffset", () => {
	test("a flat effect stays at the letters, a tall one goes half its height down", () => {
		expect(shapeOffset(FLAT)).toBe(0);
		expect(shapeOffset(TALL)).toBe(-59);
		expect(shapeOffset(HAT)).toBe(-11);
	});

	test("one that hangs below its point goes up", () => {
		expect(shapeOffset({ ...FLAT, high: 9, low: -59 })).toBe(25);
	});

	test("one that falls to the ground, or has no end, falls from the letters", () => {
		expect(shapeOffset({ ...TALL, ground: 22 })).toBe(0);
		expect(shapeOffset({ ...TALL, high: 1838 })).toBe(0);
	});
});

describe("shapeRolls", () => {
	test("not one much wider than a title, at the feet, or without an end", () => {
		for (const shape of [FLAT, TALL, HAT]) {
			expect(shapeRolls(shape)).toBe(true);
		}
		expect(shapeRolls({ ...TALL, width: 190 })).toBe(false);
		expect(shapeRolls({ ...TALL, ground: 84 })).toBe(false);
		expect(shapeRolls({ ...TALL, high: 1838 })).toBe(false);
	});
});

describe("the rendered files", () => {
	const effects: UnusualEffect[] = [
		{ id: 13, kind: "hat", name: "Burning Flames", system: "burning" },
		{ id: 3201, kind: "taunt", name: "Summer Wave", system: "wave" },
		{ id: 701, kind: "weapon", name: "Hot", system: "hot" },
	];
	const shapes = parseShapes(
		"# comment\nburning|1|21|12|0\nwave|11|107|190|0\nhot_scattergun|0|11|8|0\n"
	);

	test("the rows mark an effect no chest gives", () => {
		const text = renderEffectRows(effects, shapes)
			.map(([, rows]) => rows)
			.join("");
		expect(text).toContain('"13|hat|burning|Burning Flames",');
		expect(text).toContain('"3201|taunt|wave|Summer Wave|out",');
		expect(text).toContain('"701|weapon|hot|Hot",');
	});

	test("the plugin table has the system the game plays, with its offset", () => {
		const text = renderUnusualData(effects, shapes);
		expect(text).toContain(
			'{\n\t"burning",\n\t"wave",\n\t"hot_scattergun"\n};'
		);
		expect(text).toContain(
			"{\n\t-11.0, // burning\n\t-59.0, // wave\n\t-6.0 // hot_scattergun\n};"
		);
	});

	test("an effect without a shape is named, and has no line in the table", () => {
		const added: UnusualEffect[] = [
			{ id: 9, kind: "hat", name: "New", system: "new" },
		];
		expect(withoutShape([...effects, ...added], shapes)).toEqual(["new"]);
		expect(renderUnusualData(added, shapes)).not.toContain('"new"');
	});

	test("a broken line stops the run", () => {
		expect(() => parseShapes("burning|1|x|12|0")).toThrow("not a shape");
		expect(() => parseShapes("burning|1|21|12")).toThrow("not a shape");
	});
});

describe("the committed files", () => {
	const shapes = parseShapes(UNUSUAL_SHAPES_PATHS.map(read).join("\n"));
	const lines = read(UNUSUAL_DATA_PATH).split("\n");
	const offsets = lines.flatMap((line): [string, number][] => {
		const found = OFFSET_LINE.exec(line)?.groups;
		return found?.system ? [[found.system, Number(found.offset)]] : [];
	});

	test("the plugin table has every effect the server sends, by its shape", () => {
		const systems = UNUSUAL_EFFECTS.map(({ id }) =>
			String(unusualGameSpec(id)).split(" ").at(1)
		);
		expect(offsets.map(([system]) => system)).toEqual(systems as string[]);
		expect(
			lines
				.filter((line) => line.startsWith('\t"'))
				.map((line) => line.split('"').at(1))
		).toEqual(systems);
		for (const [system, offset] of offsets) {
			const shape = shapes.get(system);
			expect(shape && shapeOffset(shape)).toBe(offset);
		}
	});

	test("the TF2 loadout has the particle system of every taunt effect (#2041)", () => {
		expect(read(TAUNT_EFFECTS_PATH)).toBe(renderTauntEffects(UNUSUAL_EFFECTS));
	});

	test("no plugin searches the game's memory for an effect (#2041)", () => {
		const plugin = "game/tf/addons/sourcemod/scripting/titan-tf2loadout";
		for (const path of [`${plugin}.sp`, `${plugin}/give.sp`]) {
			expect(read(path)).not.toContain("TF2Econ_GetParticle");
		}
		expect(read(`${plugin}/give.sp`)).toContain("Tf2L_TauntEffect(");
	});

	test("a flat, a tall and a hat effect", () => {
		const table = new Map(offsets);
		// Luminous Shift, Dark Twilight, Burning Flames.
		expect(table.get("utaunt_luminousdrift_purple_parent")).toBe(0);
		expect(table.get("utaunt_constellations_purple_parent")).toBe(-59);
		expect(table.get("superrare_burning1")).toBe(-11);
	});

	test("the rows mark what no chest gives by the same shapes", () => {
		for (const effect of UNUSUAL_EFFECTS) {
			const system = String(unusualGameSpec(effect.id)).split(" ").at(1);
			const shape = shapes.get(system ?? "");
			expect(shape && shapeRolls(shape)).toBe(!effect.out);
		}
	});
});
