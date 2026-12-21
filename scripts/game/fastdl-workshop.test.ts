// FastDL copies of the rotation's Workshop maps (titantf/titan#724): which
// ids the map cycle lists and the name each map needs on FastDL. No network.
import { afterEach, describe, expect, test } from "bun:test";
import {
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { layout, workshopIds } from "./fastdl-workshop";

const CYCLE = readFileSync(
	join(import.meta.dir, "../../game/custom/hub/umc_mapcycle.txt"),
	"utf8"
);

let root = "";
afterEach(() => {
	if (root) {
		rmSync(root, { recursive: true, force: true });
		root = "";
	}
});

describe("Workshop maps for FastDL", () => {
	test("the cycle's Workshop ids, once each, none commented out", () => {
		const ids = workshopIds(CYCLE);
		expect(ids.length).toBeGreaterThan(100);
		expect(new Set(ids).size).toBe(ids.length);
		expect(ids).toContain("3238254048");
		// gone from the Steam Workshop and commented out (#708)
		expect(ids).not.toContain("911488601");
	});

	test("reads entries the way the cycle writes them", () => {
		const text = [
			'"G" {',
			'\t"workshop_1" { "display" "a (G)" }\r',
			'\t// "workshop_2" { "display" "b" }',
			'\t"workshop_3" {}',
			'\t"workshop_1" { "display" "a (H)" }',
			"}",
		].join("\n");
		expect(workshopIds(text)).toEqual(["1", "3"]);
	});

	test("each map gets the name the game asks FastDL for", () => {
		root = mkdtempSync(join(tmpdir(), "fastdl-workshop-"));
		const add = (id: string, ...files: string[]) => {
			mkdirSync(join(root, id), { recursive: true });
			for (const file of files) {
				writeFileSync(join(root, id, file), "x");
			}
		};
		add("3238254048", "gg_deadlock_v18.bsp");
		add("2", "a.bsp", "b.bsp");
		add("3", "readme.txt");
		add("4", "bad name.bsp");
		const ids = ["3238254048", "2", "3", "4", "5"];
		const { found, missing } = layout(root, ids);
		expect(found.map((f) => f.rel)).toEqual([
			"maps/workshop/gg_deadlock_v18.ugc3238254048.bsp",
		]);
		const src = join(root, "3238254048", "gg_deadlock_v18.bsp");
		expect(found[0]?.src).toBe(src);
		expect(missing).toEqual(["2", "3", "4", "5"]);
	});
});
