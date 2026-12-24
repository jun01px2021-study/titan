// A member's saved nameplates, frames and names (#1630): what "Wear it now"
// has to do first, and when opening another one would lose work.
import { describe, expect, test } from "bun:test";

import { PIECE_START } from "@hype/contracts/flair-piece-options";
import {
	LOOK_PIECE_MAX,
	type LookPiece,
	type LookPieces,
} from "@hype/contracts/look-pieces";

import { INITIAL_DESIGN, lookId, withPiece } from "./designer-state";
import {
	isUnsaved,
	keepPlan,
	openPiece,
	pieceName,
	withSaved,
} from "./my-pieces-model";

const START = lookId(INITIAL_DESIGN, "nameplate", false);
const CHANGED = {
	...INITIAL_DESIGN,
	...withPiece({ ...PIECE_START.nameplate, colours: ["#112233"] })(
		INITIAL_DESIGN
	),
};
const OTHER = lookId(CHANGED, "nameplate", false);

const saved = (id: string, piece = START): LookPiece => ({
	createdAt: "2026-01-01T00:00:00.000Z",
	id,
	kind: "nameplate",
	name: "Night",
	piece,
	updatedAt: "2026-01-01T00:00:00.000Z",
});
const listOf = (...pieces: LookPiece[]): LookPieces => ({
	limit: LOOK_PIECE_MAX,
	pieces,
	plus: true,
	worn: [],
});

describe("keepPlan", () => {
	const one = saved("a");
	test("a new design is saved first", () => {
		expect(
			keepPlan(listOf(one), undefined, { name: "Night", piece: OTHER })
		).toEqual({ step: "create" });
	});

	test("the open design goes on as it is, or with its changes", () => {
		const list = listOf(one);
		expect(keepPlan(list, one, { name: "Night", piece: START })).toEqual({
			id: "a",
			step: "wear",
		});
		expect(keepPlan(list, one, { name: "Night", piece: OTHER })).toEqual({
			id: "a",
			step: "save",
		});
		expect(keepPlan(list, one, { name: "Day", piece: START })).toEqual({
			id: "a",
			step: "save",
		});
	});

	test("the same design is not saved twice", () => {
		expect(
			keepPlan(listOf(one), undefined, { name: "Day", piece: START })
		).toEqual({ id: "a", step: "wear" });
	});

	test("with every place taken only a saved design can go on", () => {
		const full = listOf(...["a", "b", "c", "d", "e"].map((id) => saved(id)));
		expect(keepPlan(full, undefined, { name: "Day", piece: OTHER })).toEqual({
			step: "full",
		});
		expect(keepPlan(full, one, { name: "Day", piece: OTHER })).toEqual({
			id: "a",
			step: "save",
		});
	});
});

describe("the saved designs", () => {
	test("work is lost only when it was changed and is not saved", () => {
		expect(isUnsaved(listOf(), INITIAL_DESIGN, "nameplate")).toBe(false);
		expect(isUnsaved(listOf(), CHANGED, "nameplate")).toBe(true);
		expect(isUnsaved(listOf(saved("a", OTHER)), CHANGED, "nameplate")).toBe(
			false
		);
	});

	test("a deleted design is not open any more", () => {
		const state = { ...INITIAL_DESIGN, editing: { nameplate: "a" } };
		expect(openPiece(listOf(saved("a")), state, "nameplate")?.id).toBe("a");
		expect(openPiece(listOf(saved("b")), state, "nameplate")).toBeUndefined();
	});

	test("a saved change stays in its place, a new design goes last", () => {
		const list = listOf(saved("a"), saved("b"));
		const changed = withSaved(list, saved("a", OTHER)).pieces;
		expect(changed.map(({ id }) => id)).toEqual(["a", "b"]);
		expect(changed[0]?.piece).toBe(OTHER);
		expect(withSaved(list, saved("c")).pieces.at(-1)?.id).toBe("c");
	});

	test("a long item name is cut to the length of a design's name", () => {
		expect(pieceName("x".repeat(80))).toHaveLength(40);
		expect(pieceName(" Night ")).toBe("Night");
	});
});
