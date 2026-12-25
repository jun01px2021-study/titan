// The Item Designer's kinds that are one picture (#1630): what the store item's
// `function` holds for each, and the files the game reads.
import { describe, expect, test } from "bun:test";

import {
	DESIGN_PICTURE_ID,
	DESIGN_PICTURE_MAX,
	DESIGN_PICTURE_MIN,
	designerKind,
	designerKindForItemType,
	designFunction,
	gamePictureFiles,
	isPictureKind,
	needsDesign,
	soundFunctionName,
} from "./workshop-designer";
import { PICTURE_DESIGNER_KINDS } from "./workshop-picture-kinds";

const PICTURE = "0123456789abcdef0123456789abcdef";
const NAME = soundFunctionName("Apple Pie!", PICTURE);

describe("the kinds that are one picture", () => {
	test("a trail, an emote and a badge, each on its own loadout slot", () => {
		expect(PICTURE_DESIGNER_KINDS.map((k) => [k.id, k.slot])).toEqual([
			["trail", 16],
			["emote", 2],
			["badge", 10],
		]);
		for (const kind of PICTURE_DESIGNER_KINDS) {
			const size = kind.picture?.size ?? 0;
			expect(isPictureKind(kind)).toBe(true);
			// The normal form cannot make one.
			expect(needsDesign(kind)).toBe(true);
			expect(designerKindForItemType(kind.itemType)?.id).toBe(kind.id);
			expect(size).toBeGreaterThanOrEqual(DESIGN_PICTURE_MIN);
			expect(size).toBeLessThanOrEqual(DESIGN_PICTURE_MAX);
			// A texture of the game has sides that are powers of two.
			expect(Number.isInteger(Math.log2(size))).toBe(true);
		}
		expect(isPictureKind(designerKind("nameplate"))).toBe(false);
	});

	test("a trail is the path of its material, an emote its name, a badge nothing", () => {
		expect(NAME).toBe("ws_apple_pie_abcdef");
		const fn = (id: "badge" | "emote" | "trail") =>
			designFunction(designerKind(id), { soundName: NAME });
		expect(fn("trail")).toBe(
			`materials/Titan2/Content/Items/trail/${NAME}.vmt`
		);
		expect(fn("emote")).toBe(NAME);
		expect(fn("badge")).toBe("");
		expect(designFunction(designerKind("trail"), {})).toBe("");
	});

	test("the material and its texture lie next to each other", () => {
		expect(gamePictureFiles(designerKind("emote"), NAME)).toEqual({
			fileNames: [`${NAME}.vmt`, `${NAME}.vtf`],
			folder: "materials/Titan2/Content/Items/emote/",
		});
		expect(gamePictureFiles(designerKind("badge"), NAME)).toBeNull();
		expect(gamePictureFiles(designerKind("trail"), "")).toBeNull();
		expect(gamePictureFiles(designerKind("rem"), NAME)).toBeNull();
	});

	test("the id of a picture is 32 hex digits and nothing else", () => {
		expect(DESIGN_PICTURE_ID.test(PICTURE)).toBe(true);
		for (const bad of [
			"",
			PICTURE.slice(1),
			PICTURE.toUpperCase(),
			`${PICTURE}/..`,
		]) {
			expect(DESIGN_PICTURE_ID.test(bad)).toBe(false);
		}
	});
});
