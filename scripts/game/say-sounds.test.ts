// Say sounds (#1697): titan-saysounds plays the sounds that the shop sells, so
// its table (titan-saysounds/sounds.sp) is the list of @hype/contracts.
// `bun run game:test`.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import {
	SAY_SOUND_ITEM_TYPE,
	SAY_SOUNDS,
} from "../../packages/contracts/src/say-sounds";

const OLD_PLUGIN = /TITAN_HUB_PLUGINS="[^"]*\bsaysounds\b/;
const LIST_INCLUDE = /^INCLUDE = "(.+)\.inc"$/m;
const LIST_RECORD = /^RECORD = "(.+)"$/m;
const NOT_PLAIN = /[^a-z0-9]/g;

const GAME = join(import.meta.dir, "..", "..", "game");
const read = (rel: string) =>
	readFileSync(join(GAME, rel), "utf8").replaceAll("\r\n", "\n");
const plugin = (rel: string) => read(`tf/addons/sourcemod/scripting/${rel}`);

/** The quoted rows of one `static const char` table. */
const table = (source: string, name: string): string[] => {
	const start = source.indexOf(`${name}[][] =`);
	expect(start).toBeGreaterThan(-1);
	const rows = source.slice(start, source.indexOf("};", start));
	return [...rows.matchAll(/^\t"(.+)",?$/gm)].map((match) => match[1] ?? "");
};

describe("say sounds in the plugin", () => {
	const sounds = plugin("titan-saysounds/sounds.sp");
	const main = plugin("titan-saysounds.sp");

	test("the same slugs, names and words as the shop items", () => {
		expect(table(sounds, "s_sSoundRows")).toEqual(
			SAY_SOUNDS.map(({ name, slug, word }) => `${slug}|${name}|${word}`)
		);
	});

	test("the same clips, those of a sound together", () => {
		expect(table(sounds, "s_sClipRows")).toEqual(
			SAY_SOUNDS.flatMap(({ files, slug }) =>
				files.map((file) => `${slug}|${file}`)
			)
		);
	});

	test("every sound fits the plugin's buffers and has a clip", () => {
		const size = (name: string) =>
			Number(new RegExp(`#define ${name} (\\d+)`).exec(sounds)?.[1]);
		expect(SAY_SOUNDS.length).toBeLessThanOrEqual(size("SAY_SOUND_MAX"));
		for (const { files, name, slug, word } of SAY_SOUNDS) {
			expect(slug.length).toBeLessThan(size("SAY_SLUG_LEN"));
			expect(name.length).toBeLessThan(size("SAY_WORD_LEN"));
			expect(word.length).toBeLessThan(size("SAY_WORD_LEN"));
			expect(word).toBe(word.trim().toLowerCase());
			expect(files.length).toBeGreaterThan(0);
			for (const file of files) {
				expect(file.length).toBeLessThan(64);
			}
		}
	});

	test("a release build can put the list of titantf/Saysounds over it (#153)", () => {
		const script = read("scripts/saysounds.py");
		const include = LIST_INCLUDE.exec(script)?.[1];
		const record = LIST_RECORD.exec(script)?.[1];
		expect(sounds).toContain(`#tryinclude <${include}>\n`);
		expect(sounds).toContain("#if !defined TITAN_SAYSOUNDS_LIST\n");
		expect(script).toContain('"#define TITAN_SAYSOUNDS_LIST"');
		expect(read("scripts/plugin-release.sh")).toContain(`$LIST/${record}`);
		expect(read("../.github/workflows/saysounds.yml")).toContain(`"${record}"`);
	});

	test("asks for the item type of the shop, and only when it is switched on", () => {
		expect(main).toContain(`#define SAY_ITEM_TYPE "${SAY_SOUND_ITEM_TYPE}"`);
		expect(main).toContain('CreateConVar("titan_saysounds_must_own", "0"');
	});

	test("every word opens one sound with !sounds <word>", () => {
		const plain = (text: string) => text.toLowerCase().replace(NOT_PLAIN, "");
		const words = SAY_SOUNDS.map(({ word }) => plain(word));
		expect(new Set(words).size).toBe(words.length);
		expect(words).not.toContain("");
	});

	test("a typed word never brings a line that sells the sound", () => {
		const play = plugin("titan-saysounds/play.sp");
		expect(play).not.toContain("It costs");
		expect(play).not.toContain("to buy it.");
		expect(play).not.toContain("!shop");
	});

	test("the third-party plugin is not installed next to it", () => {
		expect(read("server/IDLE-SERVER.md")).not.toMatch(OLD_PLUGIN);
		expect(main).toContain("Say_OldPluginRuns()");
	});
});
