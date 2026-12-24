import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import {
	ART_PIECE_LEGACY_IDS,
	ART_PIECE_NUMBERS,
	ARTWORKS,
	type ArtPieceCount,
	artItemPicture,
	artOfItem,
	artworkById,
	artworkPicture,
	canFinish,
	pieceLegacyId,
	pieceName,
	spareCopies,
} from "./art-pieces";

const PUBLIC = join(import.meta.dir, "../../../apps/web/public");

const pieces = (free: number[], copies = free): ArtPieceCount[] =>
	free.map((count, i) => ({
		copies: copies[i] ?? count,
		free: count,
		number: i + 1,
	}));

describe("art pieces", () => {
	test("every item has an id of its own, and the id tells what it is", () => {
		const ids = [
			...ART_PIECE_LEGACY_IDS,
			...ARTWORKS.map(({ legacyId }) => legacyId),
		];
		expect(new Set(ids).size).toBe(ARTWORKS.length * 10);
		for (const artwork of ARTWORKS) {
			expect(artworkById(artwork.id)).toBe(artwork);
			expect(artOfItem(artwork.legacyId)).toEqual({ artwork, piece: null });
			for (const piece of ART_PIECE_NUMBERS) {
				expect(artOfItem(pieceLegacyId(artwork, piece))).toEqual({
					artwork,
					piece,
				});
			}
		}
		expect(artOfItem(null)).toBeNull();
		expect(artOfItem(1)).toBeNull();
		expect(artworkById("nothing")).toBeNull();
	});

	test("names count the pieces from one", () => {
		const [first] = ARTWORKS;
		expect(first && pieceName(first, 4)).toBe("Art Piece: Halloween 4/9");
	});

	test("every picture is there, small ones too, and credited", () => {
		const credits = readFileSync(
			join(PUBLIC, "art/jigsaws/CREDITS.md"),
			"utf8"
		);
		for (const artwork of ARTWORKS) {
			expect(existsSync(join(PUBLIC, artworkPicture(artwork)))).toBe(true);
			expect(credits).toContain(`\`${artwork.id}.webp\``);
			for (const piece of [undefined, ...ART_PIECE_NUMBERS]) {
				const picture = artItemPicture(artwork, piece);
				expect(existsSync(join(PUBLIC, picture))).toBe(true);
				const small = picture.replace("art/items/", "art/items-256/");
				expect(existsSync(join(PUBLIC, small))).toBe(true);
			}
		}
	});

	test("an artwork needs a free copy of every piece", () => {
		expect(canFinish(pieces([1, 1, 1, 1, 1, 1, 1, 1, 1]))).toBe(true);
		expect(canFinish(pieces([3, 1, 1, 1, 0, 1, 1, 1, 1]))).toBe(false);
		expect(canFinish([])).toBe(false);
	});

	test("spares are the copies past the first", () => {
		const [none, one, three] = pieces([0, 1, 3]);
		expect(none && spareCopies(none)).toBe(0);
		expect(one && spareCopies(one)).toBe(0);
		expect(three && spareCopies(three)).toBe(2);
	});
});
