import { describe, expect, test } from "bun:test";

import { CARD_COVER, mapCoverArt, TILE_COVER } from "./map-cover";

const MAP = "https://media.titan.tf/maps/koth_viaduct.webp";

describe("mapCoverArt", () => {
	test("a map's picture comes as wide as its place needs", () => {
		expect(mapCoverArt(MAP, TILE_COVER)).toEndWith(
			"/img/v1/256/media/maps/koth_viaduct.webp.webp"
		);
		expect(mapCoverArt(MAP, CARD_COVER)).toEndWith(
			"/img/v1/1024/media/maps/koth_viaduct.webp.webp"
		);
	});

	test("a picture from another place stays as it is", () => {
		const other = "https://i.imgur.com/abcdefg.png";
		expect(mapCoverArt(other, TILE_COVER)).toBe(other);
	});
});
