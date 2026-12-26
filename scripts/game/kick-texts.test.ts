// The game cuts the reason of a disconnect off after about 126 characters
// (titantf/titan#2298: "get Titan+ on titan"). Every link in a kick message of
// our plugins has to end well before that, whatever is filled in before it.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const SCRIPTING = join(
	import.meta.dir,
	"..",
	"..",
	"game/tf/addons/sourcemod/scripting"
);
/** Room for the last link, with a margin below what the game shows. */
const LIMIT = 115;
const KICK = /KickClient\(client, "([^"]*)"/g;
const LINK = /titan\.tf\/[a-z/]+/g;

/** The files that kick with a link, and the longest value of each blank. */
const FILES: Record<string, readonly string[]> = {
	"titan-admin/bans.sp": [" on this server", "until 26 Sep 2026, 12:00 GMT+8"],
	"titan-server/door.sp": ["10"],
	"titan-server/reserved.sp": ["10"],
};

/** Every kick text of a file with its blanks filled in, up to its last link. */
function kicks(file: string, blanks: readonly string[]): string[] {
	const source = readFileSync(join(SCRIPTING, file), "utf8");
	return [...source.matchAll(KICK)].map((match) => {
		const rest = [...blanks];
		const text = (match[1] ?? "").replace(/%[ds]/g, () => rest.shift() ?? "");
		const last = [...text.matchAll(LINK)].at(-1);
		return last ? text.slice(0, last.index + last[0].length) : text;
	});
}

/** What the others on the server read: how a kick text starts, and their line. */
function shortLines(): [string, string][] {
	const source = readFileSync(
		join(SCRIPTING, "titan-server/gameevents.sp"),
		"utf8"
	);
	const table = source.split("KICK_LINES[][][] = {")[1]?.split("};")[0] ?? "";
	return [...table.matchAll(/\{ "([^"]+)", "([^"]+)" \}/g)].map((match) => [
		match[1] ?? "",
		match[2] ?? "",
	]);
}

describe("kick messages", () => {
	test("the others on the server read one short line, without the link", () => {
		const lines = shortLines();
		for (const [file, blanks] of Object.entries(FILES)) {
			for (const text of kicks(file, blanks)) {
				const line = lines.find(([start]) => text.startsWith(start))?.[1];
				expect(line, text).toBeDefined();
				expect(line?.length, text).toBeLessThanOrEqual(60);
				expect(line).not.toContain("titan.tf/");
			}
		}
	});

	test.each(Object.entries(FILES))(
		"%s: the links are never cut off",
		(file, blanks) => {
			const texts = kicks(file, blanks);
			expect(texts.length).toBeGreaterThan(0);
			for (const text of texts) {
				expect(text).toContain("titan.tf/");
				expect(text.length, text).toBeLessThanOrEqual(LIMIT);
			}
		}
	);
});
