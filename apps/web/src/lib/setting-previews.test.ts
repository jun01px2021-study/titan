/// <reference types="bun" />

// Every setting is either drawn, shown by its own control, or has a reason
// why there is nothing to draw (#1688). A new setting fails here until it is
// in one of the lists; a removed one fails until it is out of them.

import { describe, expect, test } from "bun:test";
import { PLAYER_SETTINGS } from "@hype/contracts/player-settings";

import {
	hasPreview,
	NO_PREVIEW,
	OWN_PREVIEWS,
	previewId,
	SETTING_PREVIEWS,
} from "./setting-previews";
import { settingsEntries } from "./settings-index";

const LISTS = [SETTING_PREVIEWS, OWN_PREVIEWS, NO_PREVIEW];
const SETTINGS = new Set([
	...PLAYER_SETTINGS.map(({ key }) => key as string),
	...settingsEntries().map(previewId),
]);

describe("setting previews", () => {
	test("every setting is drawn, or says why not", () => {
		const unlisted = [...SETTINGS].filter(
			(id) => !LISTS.some((list) => Object.hasOwn(list, id))
		);
		expect(unlisted).toEqual([]);
	});

	test("every listed setting exists, and is in one list only", () => {
		const listed = LISTS.flatMap((list) => Object.keys(list));
		expect(listed.filter((id) => !SETTINGS.has(id))).toEqual([]);
		expect(new Set(listed).size).toBe(listed.length);
	});

	test("the look settings are never without one", () => {
		const looks = PLAYER_SETTINGS.filter(({ section }) =>
			["badges", "center", "feed", "hud", "look", "plus", "right"].includes(
				section
			)
		).map(({ key }) => key as string);
		expect(looks.filter((id) => Object.hasOwn(NO_PREVIEW, id))).toEqual([]);
	});

	test("a setting is named by its key, its row or its label", () => {
		expect(previewId({ anchor: "setting-fov", label: "Field of View" })).toBe(
			"fov"
		);
		expect(previewId({ anchor: "bio", label: "Biography" })).toBe("bio");
		expect(previewId({ label: "Snow" })).toBe("Snow");
		expect(hasPreview("fov")).toBe(true);
		expect(hasPreview("volume")).toBe(false);
	});
});
