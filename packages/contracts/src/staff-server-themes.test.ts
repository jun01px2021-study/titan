// The panel's themes are the plugin's (titantf/titan#330): the same names and
// titles, in the same order, so a choice in the panel is one `sm_theme` knows.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

import {
	SERVER_THEMES,
	THEME_AUTO,
	THEME_NONE,
	THEME_RANDOM,
	themeTitle,
} from "./staff-server-themes";

const PURE = readFileSync(
	new URL(
		"../../../game/tf/addons/sourcemod/scripting/titan-seasonal/themes_table.sp",
		import.meta.url
	),
	"utf8"
);
const QUOTED = /"([^"]*)"/g;

/** The strings of one table of the plugin. */
const table = (name: string): string[] => {
	const start = PURE.indexOf(`${name}[][] =`);
	const body = PURE.slice(PURE.indexOf("{", start), PURE.indexOf("};", start));
	return [...body.matchAll(QUOTED)].map(([, text]) => text ?? "");
};

describe("the themes", () => {
	test("have the names of the plugin, in its order", () => {
		expect([THEME_NONE, ...SERVER_THEMES.map((t) => t.name)]).toEqual(
			table("g_sThemeNames")
		);
	});

	test("have the titles of the plugin", () => {
		expect([
			themeTitle(THEME_NONE),
			...SERVER_THEMES.map((t) => t.title),
		]).toEqual(table("g_sThemeTitles"));
		expect(themeTitle(THEME_RANDOM)).toBe("Random");
		expect(themeTitle(THEME_AUTO)).toBe("The usual look");
	});

	test("a theme the website does not know yet goes by its name", () => {
		expect(themeTitle("eclipse")).toBe("eclipse");
	});
});
