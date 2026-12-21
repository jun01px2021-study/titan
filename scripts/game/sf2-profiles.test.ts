// Slender Fortress boss profiles (titantf/titan#43): the numbered lists sf2.smx reads ("download", "mat_download",
// "mod_download", "mod_precache", "sound_*"). The plugin reads "1", "2", ... and stops at the first gap, and a
// repeated number hides the later entry, so a list must be numbered 1..n. mat_download names a material without
// extension (the plugin adds .vtf and .vmt), and a download names whole files (".dx80" alone is not one).
// `bun run game:test`.
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

const ROOT = join(import.meta.dir, "..", "..");
const SF2 = join(ROOT, "game/tf/addons/sourcemod/configs/sf2");

const ENTRY = /^\s*"(\d+)"\s+"([^"]*)"/;
const NAME = /^\s*"([^"]+)"\s*(?:\/\/.*)?$/;
const COMMENT_LINE = /^\s*\/\/.*$/;
const LISTS = new Set([
	"download",
	"mat_download",
	"mod_download",
	"mod_precache",
]);
const MATERIAL_EXT = /\.(?:vmt|vtf)$/i;
const BARE_VTX = /\.dx[89]0$/i;

interface List {
	entries: { n: number; value: string }[];
	file: string;
	line: number;
	name: string;
}

/** The innermost `"name" { "1" "..." }` blocks of a profile file. */
function lists(file: string): List[] {
	const lines = readFileSync(file, "utf8").replaceAll("\r\n", "\n").split("\n");
	const found: List[] = [];
	const stack: List[] = [];
	let name = "";
	for (const [i, raw] of lines.entries()) {
		const text = raw.replace(COMMENT_LINE, "");
		const trimmed = text.trim();
		if (trimmed === "{") {
			stack.push({
				entries: [],
				file: relative(SF2, file),
				line: i + 1,
				name: name.toLowerCase(),
			});
		} else if (trimmed === "}") {
			const list = stack.pop();
			if (list && list.entries.length > 0) {
				found.push(list);
			}
		} else {
			const entry = text.match(ENTRY);
			const top = stack.at(-1);
			if (entry && top) {
				top.entries.push({ n: Number(entry[1]), value: entry[2] ?? "" });
			}
			name = text.match(NAME)?.[1] ?? name;
		}
	}
	return found;
}

function cfgFiles(dir: string): string[] {
	return readdirSync(dir, { recursive: true, withFileTypes: true })
		.filter((entry) => entry.isFile() && entry.name.endsWith(".cfg"))
		.map((entry) => join(entry.parentPath, entry.name));
}

const PROFILE_LISTS = [
	join(SF2, "profiles.cfg"),
	...cfgFiles(join(SF2, "profiles")),
]
	.flatMap(lists)
	.filter((list) => LISTS.has(list.name) || list.name.startsWith("sound_"));

describe("Slender Fortress boss profile lists (#43)", () => {
	test("the profiles have download lists", () => {
		expect(
			PROFILE_LISTS.filter((list) => list.name === "mod_download").length
		).toBeGreaterThan(100);
	});

	test("every list is numbered 1..n", () => {
		const bad = PROFILE_LISTS.filter((list) =>
			list.entries.some((entry, i) => entry.n !== i + 1)
		).map(
			(list) =>
				`${list.file}:${list.line} ${list.name} ${list.entries.map((e) => e.n).join(",")}`
		);
		expect(bad).toEqual([]);
	});

	test("mat_download names materials without extension", () => {
		const bad = PROFILE_LISTS.filter(
			(list) => list.name === "mat_download"
		).flatMap((list) =>
			list.entries
				.filter((e) => MATERIAL_EXT.test(e.value))
				.map((e) => `${list.file}: ${e.value}`)
		);
		expect(bad).toEqual([]);
	});

	test("download names whole model files", () => {
		const bad = PROFILE_LISTS.filter(
			(list) => list.name === "download"
		).flatMap((list) =>
			list.entries
				.filter((e) => BARE_VTX.test(e.value))
				.map((e) => `${list.file}: ${e.value}`)
		);
		expect(bad).toEqual([]);
	});
});
