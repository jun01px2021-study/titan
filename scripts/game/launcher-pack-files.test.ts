// The check that the live launcher packs hold the servers' files
// (titantf/titan#2074), without the live packs. `bun run game:test`.
import { describe, expect, test } from "bun:test";

import {
	KNOWN_GAPS,
	LIST_PACK,
	listNames,
	type PackFile,
	parseList,
	problemsOf,
	readList,
} from "./launcher-pack-files";

const GIT_SHA = "a".repeat(40);
const SHA256 = "b".repeat(64);
const MODEL = "models/titan/statue/scout.mdl";
const held = (over: Partial<PackFile> = {}): PackFile => ({
	path: MODEL,
	sha256: SHA256,
	size: 10,
	...over,
});

describe("launcher packs hold the servers' files (#2074)", () => {
	test("every list names its pack and can be read", () => {
		expect(listNames()).toEqual(Object.keys(LIST_PACK).sort());
		for (const name of listNames()) {
			expect(readList(name).length).toBeGreaterThan(0);
		}
	});

	test("every known gap is still about a listed file", () => {
		const paths = listNames().flatMap((name) =>
			readList(name).map((file) => file.path.toLowerCase())
		);
		for (const gap of KNOWN_GAPS) {
			expect(paths.some((path) => path.startsWith(gap.paths))).toBe(true);
		}
	});

	test("reads the three formats and refuses another line", () => {
		const text = [
			"# comment",
			`${SHA256}  ${MODEL}`,
			`${GIT_SHA}\t10\t${MODEL}`,
			`map\ta.wav\t1.50\t${GIT_SHA}\ttitan/a.mp3`,
			"",
		].join("\n");
		expect(parseList("x", text)).toEqual([
			{ path: MODEL, sha256: SHA256 },
			{ path: MODEL, size: 10 },
			{ path: "sound/titan/a.mp3" },
		]);
		expect(() => parseList("x", "models/a.mdl")).toThrow("cannot read");
		expect(() => parseList("x", "# nothing")).toThrow("no files");
	});

	test("a missing file and an old version are problems, the case is not", () => {
		const listed = [{ path: MODEL, size: 10 }];
		expect(problemsOf("core", listed, [])).toEqual([`${MODEL}: not in core`]);
		expect(problemsOf("core", listed, [held({ size: 9 })])).toHaveLength(1);
		expect(
			problemsOf("core", [{ path: MODEL, sha256: "c".repeat(64) }], [held()])
		).toHaveLength(1);
		expect(
			problemsOf("core", listed, [held({ path: MODEL.toUpperCase() })])
		).toEqual([]);
	});

	test("a known gap is no problem until its files are published", () => {
		const gaps = [{ issue: "#1", paths: "models/titan/statue/" }];
		expect(problemsOf("core", [{ path: MODEL }], [], gaps)).toEqual([]);
	});

	test("files an author keeps out of the pack are no problem there", () => {
		const listed = [{ path: "models/predatorcz/amnesia/grunt.mdl", size: 1 }];
		expect(problemsOf("mode-sf2", listed, [])).toEqual([]);
		expect(problemsOf("core", listed, [])).toHaveLength(1);
	});
});
