// Mission names (titantf/titan#1151): every popfile setup.sh installs is
// mvm_<map>_<difficulty>_<mission>, so a new one named otherwise fails here.
// mission-renames.txt lists the old names; the site's copy is up to date.
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import {
	mapOfPopfile,
	PULLED_PATH,
	readMaps,
	readPulled,
} from "./gen-missions";
import {
	onTemplate,
	RENAMES_JSON_PATH,
	RENAMES_PATH,
	readRenameMaps,
	readRenames,
	renderRenames,
} from "./mission-renames";

const ROOT = join(import.meta.dir, "..", "..");
const FOLDERS = [
	"game/custom/mvm/potato-memes/scripts/population",
	"game/custom/mvm/population",
	"game/custom/mvm/population-community",
];
const POPFILE = /^mvm_.*\.pop$/iu;
const COMMENT = /\/\/[^\n]*/gu;
const SPACE = /\s+/gu;
const read = (path: string) =>
	readFileSync(join(ROOT, path), "utf8").replaceAll("\r\n", "\n");
/** A popfile without comments, spacing or case: two alike here are one mission. */
const wavesOf = (path: string) =>
	read(path).replaceAll(COMMENT, "").replaceAll(SPACE, "").toLowerCase();

const maps = readMaps();
const pulled = readPulled(read(PULLED_PATH));
const renamesText = read(RENAMES_PATH);
const renames = readRenames(renamesText);
/** The rotation and the `// map:` lines: server-only old names are on maps off the rotation. */
const offRotation = readRenameMaps(renamesText);
const renameMaps = [...maps, ...offRotation];
const popfiles = FOLDERS.flatMap((folder) =>
	readdirSync(join(ROOT, folder))
		.filter((file) => POPFILE.test(file))
		.map((file) => file.slice(0, -".pop".length))
);

describe("popfile names", () => {
	test("the template: a map, nor/int/adv/exp, the mission in lower case", () => {
		expect(onTemplate(maps, "mvm_alps_int_siege_of_the_week")).toBe(true);
		expect(onTemplate(maps, "mvm_alps_adv_default")).toBe(true);
		expect(onTemplate(maps, "mvm_alps")).toBe(false);
		expect(onTemplate(maps, "mvm_alps_advanced")).toBe(false);
		expect(onTemplate(maps, "mvm_alps_siege_int")).toBe(false);
		expect(onTemplate(maps, "mvm_alps_int_")).toBe(false);
		expect(onTemplate(maps, "mvm_alps_Int_Siege")).toBe(false);
		expect(onTemplate(maps, "mvm_nowhere_int_siege")).toBe(false);
	});

	test("every mission in play follows it (pulled ones are never offered)", () => {
		expect(popfiles.length).toBeGreaterThan(400);
		const off = popfiles.filter(
			(name) => !(pulled.has(name.toLowerCase()) || onTemplate(maps, name))
		);
		expect(off).toEqual([]);
	});

	// #1047: a mission saved under two names shows twice in the !missions menu.
	test("no two popfiles of one map have the same waves", () => {
		const first = new Map<string, string>();
		const copies: string[] = [];
		for (const folder of FOLDERS) {
			for (const file of readdirSync(join(ROOT, folder))) {
				const name = file.slice(0, -".pop".length);
				const map = mapOfPopfile(maps, name);
				if (
					!POPFILE.test(file) ||
					map === null ||
					pulled.has(name.toLowerCase())
				) {
					continue;
				}
				const key = `${map.toLowerCase()}\n${wavesOf(`${folder}/${file}`)}`;
				const kept = first.get(key);
				if (kept === undefined) {
					first.set(key, name);
				} else {
					copies.push(`${name} is a copy of ${kept}`);
				}
			}
		}
		expect(copies).toEqual([]);
	});
});

describe("mission-renames.txt", () => {
	test("every line an old name and a new one on the template, each old name once", () => {
		expect(renames.length).toBeGreaterThan(400);
		const seen = new Set<string>();
		for (const { from, to } of renames) {
			expect({ from, to, ok: onTemplate(renameMaps, to) }).toEqual({
				from,
				ok: true,
				to,
			});
			expect(seen.has(from.toLowerCase())).toBe(false);
			seen.add(from.toLowerCase());
		}
	});

	test("an old name is gone from the repo, and never a new name", () => {
		const names = new Set(popfiles.map((name) => name.toLowerCase()));
		const news = new Set(renames.map(({ to }) => to.toLowerCase()));
		for (const { from, to } of renames) {
			expect({ from, inRepo: names.has(from.toLowerCase()) }).toEqual({
				from,
				inRepo: false,
			});
			// Only a change of case (mvm_bigrock_Exp_Melty_Machines) keeps the name.
			const caseOnly = from.toLowerCase() === to.toLowerCase();
			expect({
				from,
				isNew: !caseOnly && news.has(from.toLowerCase()),
			}).toEqual({ from, isNew: false });
		}
	});

	test("a pulled mission keeps its name: titan-mvm finds it by that name", () => {
		expect(
			renames.filter(({ from }) => pulled.has(from.toLowerCase()))
		).toEqual([]);
	});

	test("a renamed mission stays on its map", () => {
		for (const { from, to } of renames) {
			const map = mapOfPopfile(renameMaps, from)?.toLowerCase() ?? null;
			expect({ from, map: mapOfPopfile(renameMaps, to) }).toEqual({
				from,
				map,
			});
		}
	});

	test("the site's copy is what `bun run game:missions` writes", () => {
		expect(read(RENAMES_JSON_PATH)).toBe(renderRenames(renameMaps, renames));
	});

	test("each `// map:` line a map off the rotation, once", () => {
		const rotation = new Set(maps.map((map) => map.toLowerCase()));
		expect(offRotation.length).toBeGreaterThan(0);
		expect(offRotation.filter((map) => rotation.has(map))).toEqual([]);
		expect(new Set(offRotation).size).toBe(offRotation.length);
	});
});
