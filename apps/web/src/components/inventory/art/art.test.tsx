/// <reference types="bun" />
// The jigsaws of the Art page (#301): what is in place, what is missing, the
// spare copies, and the link from a piece's window.
import { describe, expect, test } from "bun:test";
import {
	ART_PIECE_NUMBERS,
	ARTWORKS,
	type Artwork,
	artworkPicture,
	pieceLegacyId,
} from "@hype/contracts/art-pieces";

import { renderWithSwitches } from "@/lib/testing/render-with-switches";

import { ArtBoard } from "./art-board";
import { ArtPieceLink } from "./art-piece-link";
import { boardLabel, neededLine, sparesLine } from "./art-words";

const [ART] = ARTWORKS as [Artwork];

/** Pieces with these copies, in order; `kept` numbers have no free copy. */
const having = (copies: number[], kept: number[] = []) =>
	ART_PIECE_NUMBERS.map((number, i) => ({
		copies: copies[i] ?? 0,
		free: kept.includes(number) ? 0 : (copies[i] ?? 0),
		number,
	}));

const board = (copies: number[], framed = false) =>
	renderWithSwitches(
		<ArtBoard artwork={ART} framed={framed} pieces={having(copies)} />,
		null
	);

const pictures = (html: string) => html.split(artworkPicture(ART)).length - 1;

describe("the jigsaw", () => {
	test("puts the pieces a player has in place and counts the spares", () => {
		const html = board([1, 0, 3]);
		expect(pictures(html)).toBe(2);
		expect(html).toContain(">+2<");
		expect(html).toContain(">2<");
		expect(html).not.toContain(">1<");
		expect(html).toContain("with pieces 1 and 3 in place");
	});

	test("is empty without pieces, and the whole picture when framed", () => {
		expect(pictures(board([]))).toBe(0);
		const framed = board([], true);
		expect(pictures(framed)).toBe(1);
		expect(framed).toContain(ART.alt);
	});
});

describe("the words under it", () => {
	test("say what is missing", () => {
		expect(neededLine(having([]))).toBe("You have none of its pieces yet.");
		expect(neededLine(having([1, 1, 1, 1, 1, 1, 1, 1]))).toBe(
			"Missing: piece 9."
		);
		expect(neededLine(having([1, 0, 1, 0, 1, 1, 1, 1, 0]))).toBe(
			"Missing: pieces 2, 4 and 9."
		);
		const all = Array.from({ length: 9 }, () => 1);
		expect(neededLine(having(all))).toBeNull();
		expect(neededLine(having(all, [7]))).toContain("only copy of piece 7");
	});

	test("count the spare copies by piece", () => {
		expect(sparesLine(having([1, 1]))).toBeNull();
		expect(sparesLine(having([3, 0, 0, 0, 2]))).toBe(
			"3 spare copies: 2 of piece 1, 1 of piece 5."
		);
	});

	test("read the full jigsaw out as the picture", () => {
		expect(
			boardLabel(ART, having(Array.from({ length: 9 }, () => 1)))
		).toContain(ART.alt);
	});
});

describe("the link in the item window", () => {
	const link = (legacyId: number) =>
		renderWithSwitches(<ArtPieceLink item={{ legacyId }} />, null);

	test("leads from a piece to its jigsaw", () => {
		expect(link(pieceLegacyId(ART, 4))).toContain(
			`href="/collection/art#${ART.id}"`
		);
		expect(link(ART.legacyId)).toBe("");
		expect(link(1)).toBe("");
	});
});
