// What the preset pages make of a look (titantf/titan#1857).
import { describe, expect, test } from "bun:test";
import {
	PLAIN_THEME_LOOK,
	SERVER_THEME_LOOKS,
	type ServerThemeLook,
	type ServerThemePreset,
	THEME_FOG_DENSITIES,
} from "@hype/contracts/staff-server-theme-looks";

import {
	hasSkyPicture,
	lookText,
	startLook,
	stepsWith,
	titleProblem,
	withFogColor,
	withFogEnd,
	withWeather,
} from "./preset-model";

const PRESET: ServerThemePreset = {
	look: { ...PLAIN_THEME_LOOK, light: 1 },
	name: "quietwoods",
	title: "Quiet woods",
	updatedAt: "2026-12-24T00:00:00.000Z",
};

describe("what a mix starts from", () => {
	test("a preset, a theme, or the map as it was made", () => {
		expect(startLook("quietwoods", [PRESET])).toEqual(PRESET.look);
		expect(startLook("autumn", [PRESET]).colors).toBe("autumn");
		expect(startLook("", [PRESET])).toEqual(PLAIN_THEME_LOOK);
		expect(startLook("constructor", [])).toEqual(PLAIN_THEME_LOOK);
	});
});

describe("one choice", () => {
	test("lightning brings the fog it glows in", () => {
		const lit = withWeather(PLAIN_THEME_LOOK, "lightning", 3);
		expect(lit.weather.lightning).toBe(3);
		expect(lit.fog.density).toBe(10);
		expect(withWeather(PLAIN_THEME_LOOK, "rain", 3).fog.density).toBe(0);
	});

	test("the fog keeps one colour, and starts before it ends", () => {
		const fog = withFogColor(PLAIN_THEME_LOOK.fog, "#040508");
		expect(fog.farColor).toBe("#040508");
		expect(withFogEnd(fog, 6000)).toMatchObject({ end: 6000, start: 300 });
	});

	test("a value between the steps stays in the list", () => {
		expect(stepsWith(THEME_FOG_DENSITIES, 28)).toEqual([
			0, 10, 15, 20, 25, 28, 30,
		]);
		expect(stepsWith([25, 50], 25)).toEqual([25, 50]);
	});
});

describe("in words", () => {
	test("a look says what differs from the map", () => {
		expect(lookText(PLAIN_THEME_LOOK)).toBe("As the map was made");
		const storm = SERVER_THEME_LOOKS.storm as ServerThemeLook;
		expect(lookText(withWeather(storm, "rain", 3))).toBe(
			"Alpine storm, dark, storm colours, fog, heavy rain, lightning"
		);
	});

	test("only skies with a picture show one", () => {
		expect(hasSkyPicture("sky_night_01")).toBe(true);
		expect(hasSkyPicture("map")).toBe(false);
		expect(hasSkyPicture("sky_halloween")).toBe(false);
		expect(hasSkyPicture("sky_of_a_map")).toBe(false);
	});

	test("a name says why it cannot be used", () => {
		expect(titleProblem(" Quiet woods 2 ")).toBeNull();
		expect(titleProblem("a")).toContain("at least 2");
		expect(titleProblem("a".repeat(25))).toContain("at most 24");
		expect(titleProblem("no; quit")).toContain("simple marks");
	});
});
