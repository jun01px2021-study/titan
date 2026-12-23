/// <reference types="bun" />

// Every drawing draws, in every value of its setting, and each value looks
// different from the others: a preview that stays the same says nothing.

import { describe, expect, test } from "bun:test";
import { PLAYER_SETTINGS } from "@hype/contracts/player-settings";
import { renderToStaticMarkup } from "react-dom/server";

import { type PreviewValue, SETTING_PREVIEWS } from "@/lib/setting-previews";

import { ICONS } from "./icons";
import { SettingPreview } from "./setting-preview";

const draw = (id: string, value: PreviewValue) =>
	renderToStaticMarkup(<SettingPreview id={id} value={value} />);

function valuesOf(id: string): PreviewValue[] {
	const setting = PLAYER_SETTINGS.find(({ key }) => key === id);
	if (setting?.type === "choice") {
		return setting.options.map(({ value }) => value);
	}
	if (setting?.type === "integer") {
		return [setting.min, setting.max];
	}
	return [true, false];
}

const DRAWN = Object.entries(SETTING_PREVIEWS);
/** These share one drawing by what the line or the post is about. */
const BY_ICON = new Set([
	"chatLine",
	"countOrList",
	"drops",
	"feedPost",
	"notice",
	"progress",
	"sideRow",
]);

describe("the drawing beside a setting", () => {
	test("is decoration, and stands still until it is on screen", () => {
		for (const [id] of DRAWN) {
			for (const value of valuesOf(id)) {
				const out = draw(id, value);
				expect(out).toStartWith('<span aria-hidden="true"');
				expect(out).not.toContain("<animate");
			}
		}
	});

	test("looks different for every value", () => {
		// The navigation bar is drawn from the look itself, not from a value.
		const alike = DRAWN.filter(([, name]) => name !== "navbar")
			.map(([id]) => id)
			.filter((id) => {
				const values = valuesOf(id);
				return (
					new Set(values.map((value) => draw(id, value))).size < values.length
				);
			});
		expect(alike).toEqual([]);
	});

	test("says what it is about where many share a drawing", () => {
		const shared = DRAWN.filter(([, name]) => BY_ICON.has(name)).map(
			([id]) => id
		);
		expect(Object.keys(ICONS).sort()).toEqual(shared.sort());
	});

	test("is not there for a setting without one", () => {
		expect(draw("volume", 50)).toBe("");
	});
});
