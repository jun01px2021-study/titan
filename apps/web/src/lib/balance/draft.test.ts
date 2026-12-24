import { expect, test } from "bun:test";
import { LINE_TEXT } from "@hype/contracts/balance/lists";

import { draftPreview, takenOut, tidyDraft } from "./draft";

const live = [
	{ name: "damage bonus", value: "8" },
	{ name: "fire rate bonus", value: "0.4" },
];

test("the preview has every usable value", () => {
	const rows = [
		{ name: "damage bonus", value: "7" },
		{ name: "fire rate bonus", value: "0.4" },
	];
	expect(draftPreview("x1000", rows, live)).toEqual(rows);
});

test("a box that is empty for a moment shows the live value", () => {
	const rows = [
		{ name: "damage bonus", value: "" },
		{ name: "fire rate bonus", value: "0.5" },
	];
	expect(draftPreview("x1000", rows, live)).toEqual([
		{ name: "damage bonus", value: "8" },
		{ name: "fire rate bonus", value: "0.5" },
	]);
});

test("a new attribute without a value is left out", () => {
	const rows = [...live, { name: "max health additive bonus", value: "" }];
	expect(draftPreview("x1000", rows, live)).toEqual(live);
});

test("what was taken out is known, whatever its capitals", () => {
	expect(takenOut([{ name: "Damage Bonus", value: "8" }], live)).toEqual([
		{ name: "fire rate bonus", value: "0.4" },
	]);
});

test("a subtitle is sent tidy, and an empty one previews as it is now", () => {
	const text = (value: string) => [{ name: LINE_TEXT, value }];
	expect(tidyDraft("ma-subtitles", text("Hello  \nthere "))).toEqual(
		text("Hello\nthere")
	);
	expect(draftPreview("ma-subtitles", text("  "), text("Old"))).toEqual(
		text("Old")
	);
});
