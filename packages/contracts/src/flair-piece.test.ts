/// <reference types="bun" />
// The looks a player designs (#1630): the design is the id, so there is one way
// to write each one, and anything else is no known look.
import { describe, expect, test } from "bun:test";

import {
	cleanLoadout,
	FLAIR_ITEM_ID_MAX,
	findFlairItem,
	flairPriceCents,
	flairTradeable,
	isKnownPiece,
} from "./flair-catalog";
import {
	type FlairPiece,
	FRAME_MOVES,
	FRAME_SHAPES,
	type FramePiece,
	formatPiece,
	idOfPiece,
	NAME_MOVES,
	type NamePiece,
	type NameplatePiece,
	PIECE_COLOURS_MAX,
	PLATE_BORDERS,
	PLATE_PATTERNS,
	parsePiece,
	pieceOfId,
	uploadOfPiece,
} from "./flair-piece";
import {
	isMadePieceId,
	isOwnPieceId,
	PIECE_ID_MAX,
	PIECE_KINDS,
} from "./flair-piece-id";
import {
	finishPiece,
	isOfferedPiece,
	nameColours,
	PIECE_START,
} from "./flair-piece-options";
import { siteItemFunction, siteItemOfFunction } from "./site-items";
import { siteKindOfId } from "./site-look-kinds";
import { freshEffect, THEME_EFFECTS } from "./theme-effects";
import { THEME_FONTS } from "./theme-fonts";
import { THEME_MOTIONS } from "./theme-look";
import { contrastOf } from "./theme-readable";
import { TITLE_GRADIENT_MODES } from "./title-gradient";

const UPLOAD = "0123456789abcdef0123456789abcdef";
const { frame, nameplate, nameStyle } = PIECE_START;
const INKS = Array.from({ length: PIECE_COLOURS_MAX }, () => "#a1b2c3");
const longestFont = THEME_FONTS.map((font) => font.id).reduce((a, b) =>
	b.length > a.length ? b : a
);

const FULL_PLATE: NameplatePiece = {
	angle: 359,
	border: { colour: "#ffd700", style: "double", width: 3 },
	colours: INKS,
	kind: "nameplate",
	motion: {
		amount: 100,
		color: "#a1b2c3",
		direction: 359,
		// As long as the id of an effect may be.
		id: "e".repeat(24),
		size: 200,
		speed: 200,
	},
	pattern: "stripes",
	picture: { upload: UPLOAD, x: 100, y: 0, zoom: 1.25 },
};
const FULL_FRAME: FramePiece = {
	colours: INKS,
	glow: 3,
	kind: "frame",
	move: "shine",
	picture: { size: 150, upload: UPLOAD },
	shape: "hexagon",
	width: 10,
};
const FULL_NAME: NamePiece = {
	day: INKS,
	font: longestFont,
	glow: 3,
	kind: "nameStyle",
	move: "sweep",
	night: INKS,
	outline: { colour: "#102030", width: 2 },
	spacing: 1,
	weight: 900,
};

const ALL: FlairPiece[] = [
	frame,
	nameplate,
	nameStyle,
	FULL_PLATE,
	FULL_FRAME,
	FULL_NAME,
	...PLATE_PATTERNS.map((pattern) => ({ ...nameplate, pattern })),
	...PLATE_BORDERS.map((style) => ({
		...nameplate,
		border: { colour: "#000000", style, width: 1 },
	})),
	...THEME_MOTIONS.map((motion) => ({ ...nameplate, motion })),
	...THEME_EFFECTS.map((item) => ({ ...nameplate, motion: freshEffect(item) })),
	...FRAME_SHAPES.map((shape) => ({ ...frame, shape })),
	...FRAME_MOVES.map((move) => ({ ...frame, move })),
	...NAME_MOVES.map((move) => ({ ...nameStyle, move })),
	...THEME_FONTS.map(({ id }) => ({ ...nameStyle, font: id })),
];

describe("a design as a spec", () => {
	test("reads back as the same design, and as the same id", () => {
		for (const piece of ALL) {
			const spec = formatPiece(piece);
			expect(parsePiece(piece.kind, spec)).toEqual(piece);
			for (const made of [true, false]) {
				const id = idOfPiece(piece, made);
				expect(id.length).toBeLessThanOrEqual(PIECE_ID_MAX);
				expect(pieceOfId(id)).toEqual(piece);
				expect([isMadePieceId(id), isOwnPieceId(id)]).toEqual([made, !made]);
			}
		}
		expect(FLAIR_ITEM_ID_MAX).toBe(PIECE_ID_MAX);
	});

	test("looks as it always did: a stored id never changes", () => {
		expect(idOfPiece(FULL_FRAME, false)).toBe(
			`frame-own:1.hexagon.a1b2c3_a1b2c3_a1b2c3_a1b2c3_a1b2c3.10.3.shine.${UPLOAD}_150`
		);
		expect(idOfPiece(nameplate, true)).toBe(
			"plate-made:1.ffb347_ff5e62.100.stripes.none.none.none"
		);
		expect(
			pieceOfId("plate-own:1.ffb347.0.none.none.rain_50_190_100_75.none")
		).toMatchObject({
			motion: { amount: 50, direction: 190, id: "rain", size: 100, speed: 75 },
		});
		expect(
			pieceOfId("name-own:1.site.700.0.112233.aabbcc.000000_1.0.pulse")
		).toEqual({
			day: ["#112233"],
			font: "site",
			glow: 0,
			kind: "nameStyle",
			move: "pulse",
			night: ["#aabbcc"],
			outline: { colour: "#000000", width: 1 },
			spacing: 0,
			weight: 700,
		});
	});

	test("anything else is no design", () => {
		const good = "1.ffb347_ff5e62.100.stripes.none.none.none";
		expect(parsePiece("nameplate", good)).not.toBeNull();
		for (const bad of [
			"",
			"1",
			"2.ffb347_ff5e62.100.stripes.none.none.none",
			`${good}.none`,
			"1.FFB347.100.stripes.none.none.none",
			"1.ffb34.100.stripes.none.none.none",
			"1..100.stripes.none.none.none",
			"1.ffb347_.100.stripes.none.none.none",
			`1.${new Array(6).fill("ffb347").join("_")}.100.stripes.none.none.none`,
			"1.ffb347.360.stripes.none.none.none",
			"1.ffb347.-1.stripes.none.none.none",
			// Two ways to write one angle: only the short one counts.
			"1.ffb347.0100.stripes.none.none.none",
			"1.ffb347.007.stripes.none.none.none",
			"1.ffb347.-0.stripes.none.none.none",
			"1.ffb347.1e2.stripes.none.none.none",
			"1.ffb347.100.toString.none.none.none",
			"1.ffb347.100.stripes.solid_ffb347.none.none",
			"1.ffb347.100.stripes.solid_ffb347_9.none.none",
			"1.ffb347.100.stripes.none.constructor.none",
			"1.ffb347.100.stripes.none.none.",
			"1.ffb347.100.stripes.none.rain_50.none",
			"1.ffb347.100.stripes.none.rain_50_190_100_201.none",
			"1.ffb347.100.stripes.none.rain_050_190_100_100.none",
			"1.ffb347.100.stripes.none.rain_50_190_100_100_.none",
			"1.ffb347.100.stripes.none.rain_50_190_100_100_ffffff_1.none",
			"1.ffb347.100.stripes.none.9_50_190_100_100.none",
			"1.ffb347.100.stripes.none.none.abc_1_1_100",
			`1.ffb347.100.stripes.none.none.${UPLOAD}_101_0_100`,
			`1.ffb347.100.stripes.none.none.${UPLOAD}_0_0_99`,
		]) {
			expect([bad, parsePiece("nameplate", bad)]).toEqual([bad, null]);
		}
		// A frame's spec is no nameplate's.
		expect(parsePiece("nameplate", formatPiece(frame))).toBeNull();
		for (const id of [null, undefined, "plate-dusk", "plate-own:", "x"]) {
			expect(pieceOfId(id)).toBeNull();
		}
		expect(pieceOfId(`plate-own:${good};}`)).toBeNull();
		expect(pieceOfId(` plate-own:${good}`)).toBeNull();
		expect(pieceOfId(`plate-own:${good}\n`)).toBeNull();
	});

	test("the names move as titles do, one list", () => {
		expect([...NAME_MOVES].sort()).toEqual(
			["none" as const, ...TITLE_GRADIENT_MODES].sort()
		);
	});

	test("only fonts and effects of the shared lists are offered", () => {
		expect(
			ALL.filter((piece) => piece !== FULL_PLATE).every(isOfferedPiece)
		).toBe(true);
		expect(isOfferedPiece(FULL_PLATE)).toBe(false);
		expect(isOfferedPiece({ ...nameStyle, font: "no-such-font" })).toBe(false);
	});

	test("the picture of a design", () => {
		expect(uploadOfPiece(FULL_PLATE)).toBe(UPLOAD);
		expect(uploadOfPiece(FULL_FRAME)).toBe(UPLOAD);
		expect(uploadOfPiece(FULL_NAME)).toBeNull();
		expect(uploadOfPiece(nameplate)).toBeNull();
		expect(uploadOfPiece(null)).toBeNull();
	});
});

describe("a design among the Flair items", () => {
	test("its id finds an item with the whole design", () => {
		for (const kind of PIECE_KINDS) {
			const id = idOfPiece(PIECE_START[kind], true);
			const item = findFlairItem(id);
			expect(item).toMatchObject({ animated: false, id, kind });
			expect(item?.piece).toEqual(PIECE_START[kind]);
			expect(isKnownPiece(kind, id)).toBe(true);
			// A theme may keep a look you hold, never one of your own designs.
			expect(isKnownPiece(kind, idOfPiece(PIECE_START[kind], false))).toBe(
				false
			);
			expect(siteKindOfId(id)).toBe(kind);
		}
		expect(findFlairItem(idOfPiece(FULL_FRAME, false))?.animated).toBe(true);
		expect(findFlairItem("plate-own:1.what")).toBeUndefined();
	});

	test("an accepted one is traded and never sold by the site, an own one neither", () => {
		const made = findFlairItem(idOfPiece(nameplate, true));
		const own = findFlairItem(idOfPiece(nameplate, false));
		expect([made, own].map((i) => i && flairTradeable(i))).toEqual([
			true,
			false,
		]);
		expect([made, own].map((i) => i && flairPriceCents(i))).toEqual([
			null,
			null,
		]);
	});

	test("only an accepted one is a store item", () => {
		const ref = (made: boolean) =>
			({ id: idOfPiece(nameplate, made), source: "flair" }) as const;
		expect(siteItemOfFunction(siteItemFunction(ref(true)))).toEqual(ref(true));
		expect(siteItemOfFunction(siteItemFunction(ref(false)))).toBeNull();
	});

	test("a loadout keeps it in its own slot and drops a broken one", () => {
		const plate = idOfPiece(nameplate, false);
		const ring = idOfPiece(frame, true);
		expect(cleanLoadout({ frame: ring, nameplate: plate })).toMatchObject({
			frame: ring,
			nameplate: plate,
		});
		const wrong = cleanLoadout({ frame: plate, nameplate: "plate-own:1.what" });
		expect(wrong.frame).toBeUndefined();
		expect(wrong.nameplate).toBeUndefined();
	});
});

describe("the colours of a name", () => {
	test("can be read by day and by night, and stay as they are after that", () => {
		const { day, night, ...style } = nameStyle;
		for (const colours of [["#ffffff"], ["#000000", "#ffff00"], INKS]) {
			const piece = nameColours(style, colours);
			for (const ink of piece.day) {
				expect(contrastOf(ink, "#ffffff")).toBeGreaterThanOrEqual(4.5);
			}
			for (const ink of piece.night) {
				expect(contrastOf(ink, "#000000")).toBeGreaterThanOrEqual(4.5);
			}
			expect(finishPiece(piece)).toEqual(piece);
		}
		expect(finishPiece({ ...nameStyle, day: ["#ffffff"] })).not.toEqual(
			nameStyle
		);
		expect(day).toHaveLength(2);
		expect(night).toHaveLength(2);
	});
});
