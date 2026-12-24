// The catalog items of the art pieces (#301): nine pieces and one finished
// artwork for every entry of @hype/contracts/art-pieces. No shop sells them
// (price 0). The ensure-released-items job adds the ones that are missing.
import {
	ART_FINISH_XP,
	ART_PIECE_NUMBERS,
	ART_PIECE_TYPE,
	ART_PIECES_EACH,
	ART_SOURCE,
	ARTWORK_TYPE,
	ARTWORKS,
	artItemPicture,
	finishedName,
	pieceLegacyId,
	pieceName,
} from "@hype/contracts/art-pieces";

import { type CatalogItemDef, ensureReleasedItems } from "./released-items";

export const ART_CATALOG_ITEMS: readonly CatalogItemDef[] = ARTWORKS.flatMap(
	(artwork): CatalogItemDef[] => [
		{
			description: `The finished artwork ${artwork.name}, made from its ${ART_PIECES_EACH} art pieces and framed. ${artwork.credit}.`,
			function: "artwork",
			image: artItemPicture(artwork),
			legacyId: artwork.legacyId,
			name: finishedName(artwork),
			price: 0,
			quality: "Iconic",
			type: ARTWORK_TYPE,
		},
		...ART_PIECE_NUMBERS.map(
			(number): CatalogItemDef => ({
				description: `Piece ${number} of ${ART_PIECES_EACH} of the artwork ${artwork.name}. One of each piece makes the finished artwork, an Iconic item, and the first time also pays ${ART_FINISH_XP.toLocaleString("en-US")} XP. Pieces drop ${ART_SOURCE}. ${artwork.credit}.`,
				function: "art-piece",
				image: artItemPicture(artwork, number),
				legacyId: pieceLegacyId(artwork, number),
				name: pieceName(artwork, number),
				price: 0,
				quality: "Rare",
				type: ART_PIECE_TYPE,
			})
		),
	]
);

/** Adds the pieces and artworks the catalog does not have (how many were added). */
export const ensureArtItems = (): Promise<number> =>
	ensureReleasedItems(ART_CATALOG_ITEMS);
