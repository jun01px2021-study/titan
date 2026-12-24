// The text faces of game chat (#128): the plugin table (titan-chat/faces.sp),
// the docs page and the help article list the same shortcuts and faces, and a
// face never holds a shortcut (the plugin replaces until none is left).
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { HELP_PACK_ARTICLES } from "../../apps/server/src/services/support/help/pack";

const read = (path: string) =>
	readFileSync(join(import.meta.dir, "..", "..", path), "utf8");

const PLUGIN_ROW_RE = /\{ "(?<code>:\w+:)", "(?<face>[^"]*)" \}/gu;
const TABLE_ROW_RE = /^\| `(?<code>:\w+:)` \| `(?<face>[^`]*)` \|$/gmu;

const rows = (text: string, re: RegExp) =>
	[...text.matchAll(re)].map(
		({ groups }) => [groups?.code ?? "", groups?.face ?? ""] as const
	);

const faces = rows(
	read("game/tf/addons/sourcemod/scripting/titan-chat/faces.sp"),
	PLUGIN_ROW_RE
).map(([code, face]) => [code, face.replaceAll("\\\\", "\\")] as const);

describe("text faces of game chat", () => {
	test("each shortcut is there once, in small letters", () => {
		const codes = faces.map(([code]) => code);
		expect(codes).toContain(":shrug:");
		expect(codes).toContain(":lenny:");
		expect(codes).toContain(":thinking:");
		expect(new Set(codes).size).toBe(codes.length);
		expect(codes).toEqual(codes.map((code) => code.toLowerCase()));
	});

	test("no face holds a shortcut", () => {
		for (const [, face] of faces) {
			expect(face).not.toBe("");
			expect(faces.filter(([code]) => face.includes(code))).toEqual([]);
		}
	});

	test("the docs and the help article list them all", () => {
		const docs = read("apps/fumadocs/content/docs/formatting.mdx");
		expect(rows(docs, TABLE_ROW_RE)).toEqual(faces);
		const article = HELP_PACK_ARTICLES.find(
			(a) => a.slug === "website-formatting"
		);
		expect(rows(article?.content ?? "", TABLE_ROW_RE)).toEqual(faces);
	});
});
