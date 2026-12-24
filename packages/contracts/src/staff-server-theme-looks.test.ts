// Customize offers the same on the website as in `!themes` (titantf/titan#1857):
// the lists here are held next to the ones of titan-seasonal.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

import {
	fogDistanceOf,
	SERVER_THEME_LOOKS,
	THEME_AMOUNTS,
	THEME_COLORS,
	THEME_FOG_COLORS,
	THEME_FOG_DENSITIES,
	THEME_FOG_DISTANCES,
	THEME_LIGHTS,
	THEME_SKIES,
	THEME_STRENGTHS,
	THEME_WEATHERS,
} from "./staff-server-theme-looks";
import { SERVER_THEMES } from "./staff-server-themes";

const plugin = (file: string) =>
	readFileSync(
		new URL(
			`../../../game/tf/addons/sourcemod/scripting/titan-seasonal/${file}`,
			import.meta.url
		),
		"utf8"
	).replaceAll("\r\n", "\n");
const LOOK = plugin("themes_look.sp");
const SKIES = plugin("themes_skies.sp");
const TABLE = plugin("themes_table.sp");

const QUOTED = /"([^"]*)"/g;
const NUMBER = /\d+(?:\.\d+)?/g;
const COMMENT = /\/\/.*/g;

/** What stands between the braces of one table of the plugin. */
function body(source: string, name: string): string {
	const from = source.slice(source.indexOf(`${name}[`) + name.length);
	const open = from.indexOf("{", from.indexOf("="));
	return from.slice(open + 1, from.indexOf("};", open)).replace(COMMENT, "");
}
const strings = (source: string, name: string) =>
	[...body(source, name).matchAll(QUOTED)].map(([, text]) => text ?? "");
const numbers = (source: string, name: string) =>
	(body(source, name).match(NUMBER) ?? []).map(Number);

const hex = (rgb: readonly number[]) =>
	`#${rgb.map((part) => part.toString(16).padStart(2, "0")).join("")}`;
const colors = (source: string, name: string) => {
	const all = numbers(source, name);
	return Array.from({ length: all.length / 3 }, (_, i) =>
		hex(all.slice(i * 3, i * 3 + 3))
	);
};

describe("the parts of a mix", () => {
	test("have the skies of the plugin, in its order", () => {
		expect(THEME_SKIES.map((sky) => sky.name)).toEqual(
			strings(SKIES, "g_sSkyNames")
		);
		expect(THEME_SKIES.map((sky) => sky.title)).toEqual(
			strings(SKIES, "g_sSkyTitles")
		);
	});

	test("have its light, colours and weather", () => {
		const lower = (titles: readonly string[]) =>
			titles.map((title) => title.toLowerCase());
		expect(lower(THEME_LIGHTS)).toEqual(strings(LOOK, "g_sLookLights"));
		expect(THEME_COLORS.map((color) => color.name as string)).toEqual(
			strings(LOOK, "g_sLookColors")
		);
		expect(lower(THEME_COLORS.map((color) => color.title))).toEqual(
			strings(LOOK, "g_sLookColorTitles")
		);
		expect([...THEME_STRENGTHS] as number[]).toEqual(
			numbers(LOOK, "g_iLookStrengths")
		);
		expect(lower(THEME_AMOUNTS)).toEqual(strings(LOOK, "g_sLookAmounts"));
		expect(THEME_WEATHERS.map(({ key }) => key as string).sort()).toEqual(
			strings(LOOK, "g_sLookAirKeys").sort()
		);
		expect(THEME_WEATHERS.map(({ title }) => title as string).sort()).toEqual(
			strings(LOOK, "g_sLookAirTitles").sort()
		);
	});

	test("have its fog", () => {
		expect(THEME_FOG_COLORS.map((color) => color.hex as string)).toEqual(
			colors(LOOK, "g_iLookFogColors")
		);
		expect(THEME_FOG_COLORS.map((color) => color.name as string)).toEqual(
			strings(LOOK, "g_sLookFogTitles")
		);
		expect(THEME_FOG_DISTANCES.map(({ end }) => end as number)).toEqual(
			numbers(LOOK, "g_flLookFar")
		);
		expect([...THEME_FOG_DENSITIES] as number[]).toEqual(
			numbers(LOOK, "g_iLookThick")
		);
		expect(fogDistanceOf(2600)).toBe(2500);
		expect(fogDistanceOf(8000)).toBe(6000);
	});
});

describe("the looks of our themes", () => {
	test("are the ones of the plugin", () => {
		const names = strings(TABLE, "g_sThemeNames");
		const skies = strings(TABLE, "g_sThemeSky");
		const files = strings(TABLE, "g_sThemeColors");
		const fog = colors(TABLE, "g_iThemeFogColor");
		const far = colors(TABLE, "g_iThemeSkyFogColor");
		const density = numbers(TABLE, "g_flThemeFogDensity");
		expect(Object.keys(SERVER_THEME_LOOKS).sort()).toEqual(
			SERVER_THEMES.map((theme) => theme.name).sort()
		);
		for (const [name, look] of Object.entries(SERVER_THEME_LOOKS)) {
			const at = names.indexOf(name);
			expect({
				colors: look.colors,
				density: look.fog.density,
				far: look.fog.farColor,
				fog: look.fog.color,
				name,
				sky: look.sky,
			}).toEqual({
				colors: files[at] ?? "?",
				density: Math.round((density[at] ?? -1) * 100),
				far: far[at] ?? "?",
				fog: fog[at] ?? "?",
				name,
				sky: skies[at] ?? "?",
			});
		}
	});
});
