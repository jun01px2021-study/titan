// The function of a nameplate, avatar frame or name style designed in the
// Workshop (#1630), as the Item Editor checks it. Pure: no database.
import { describe, expect, test } from "bun:test";
import { idOfPiece } from "@hype/contracts/flair-piece";
import { PIECE_START } from "@hype/contracts/flair-piece-options";
import { SITE_ITEM_TYPE, siteItemFunction } from "@hype/contracts/site-items";

import { functionProblem } from "./rules";

const functionOf = (id: string) => siteItemFunction({ id, source: "flair" });

describe("a designed look", () => {
	test("is a function of a Site Look, and of nothing else", () => {
		for (const piece of Object.values(PIECE_START)) {
			const fn = functionOf(idOfPiece(piece, true));
			expect(functionProblem(SITE_ITEM_TYPE, fn)).toBeNull();
			expect(functionProblem("Consumable", fn)).not.toBeNull();
		}
	});

	test("must be a design that can be read, and not a player's own", () => {
		for (const id of [
			"plate-made:1.nonsense",
			idOfPiece(PIECE_START.frame, false),
		]) {
			expect(functionProblem(SITE_ITEM_TYPE, functionOf(id))).not.toBeNull();
		}
	});
});
