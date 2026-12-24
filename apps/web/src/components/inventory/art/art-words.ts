// What the Art page says about a player's pieces (#301).
import {
	ART_PIECES_EACH,
	type ArtPieceCount,
	type Artwork,
	canFinish,
	spareCopies,
} from "@hype/contracts/art-pieces";

import { countLabel } from "@/lib/format";

/** How many different pieces of an artwork the player holds. */
export const heldPieces = (pieces: readonly ArtPieceCount[]): number =>
	pieces.filter(({ copies }) => copies > 0).length;

export const spareTotal = (pieces: readonly ArtPieceCount[]): number =>
	pieces.reduce((sum, piece) => sum + spareCopies(piece), 0);

/** "2, 4 and 9" */
const listed = (numbers: readonly number[]): string =>
	numbers.length < 2
		? numbers.join("")
		: `${numbers.slice(0, -1).join(", ")} and ${numbers.at(-1)}`;

const numbersOf = (
	pieces: readonly ArtPieceCount[],
	when: (piece: ArtPieceCount) => boolean
) => pieces.filter(when).map(({ number }) => number);

const pieceWord = (numbers: readonly number[]) =>
	numbers.length === 1 ? "piece" : "pieces";

/** The jigsaw for a screen reader. */
export function boardLabel(
	artwork: Artwork,
	pieces: readonly ArtPieceCount[]
): string {
	const held = numbersOf(pieces, ({ copies }) => copies > 0);
	if (held.length === 0) {
		return `The jigsaw of ${artwork.name}, with no pieces yet`;
	}
	if (held.length === ART_PIECES_EACH) {
		return `The full jigsaw of ${artwork.name}: ${artwork.alt}`;
	}
	return `The jigsaw of ${artwork.name}, with ${pieceWord(held)} ${listed(held)} in place`;
}

/** What is still needed, or null when the artwork can be finished. */
export function neededLine(pieces: readonly ArtPieceCount[]): string | null {
	if (canFinish(pieces)) {
		return null;
	}
	const missing = numbersOf(pieces, ({ copies }) => copies === 0);
	if (missing.length === ART_PIECES_EACH) {
		return "You have none of its pieces yet.";
	}
	if (missing.length > 0) {
		return `Missing: ${pieceWord(missing)} ${listed(missing)}.`;
	}
	const kept = numbersOf(pieces, ({ free }) => free === 0);
	return `Your only copy of ${pieceWord(kept)} ${listed(kept)} is a favourite or in a trade. Free it in your inventory first.`;
}

/** "3 spare copies: 2 of piece 1, 1 of piece 5", or null without spares. */
export function sparesLine(pieces: readonly ArtPieceCount[]): string | null {
	const total = spareTotal(pieces);
	if (total === 0) {
		return null;
	}
	const each = pieces
		.filter((piece) => spareCopies(piece) > 0)
		.map((piece) => `${spareCopies(piece)} of piece ${piece.number}`);
	return `${countLabel(total, "spare copy", "spare copies")}: ${each.join(", ")}.`;
}
