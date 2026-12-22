import { describe, expect, test } from "bun:test";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import {
	earnedMedalIds,
	MEDAL_ITEMS,
	medalItemImage,
} from "@hype/contracts/medal-items";

import { type MedalSources, medalCollection } from "./medal-catalog";

// The medal items (@hype/contracts/medal-items) are the collection's medals:
// the same ids, names and earned rule, and each has its picture as a file.
const ART = join(import.meta.dir, "../../../../public/art/medals");

const sources = (career: number | null): MedalSources => ({
	flair: null,
	levels: career
		? { battlepass: null, cards: null, career, items: null, season: null }
		: null,
	progress: null,
	seasonList: [],
	seasons: null,
	years: null,
});
const medals = (s: MedalSources) =>
	medalCollection(s).flatMap((group) => group.medals);

describe("medal items", () => {
	test("are the collection's medals, by the same names", () => {
		const names = (list: readonly { id: string; name: string }[]) =>
			Object.fromEntries(list.map(({ id, name }) => [id, name]));
		expect(names(MEDAL_ITEMS)).toEqual(names(medals(sources(null))));
	});

	test("are earned by the same career levels", () => {
		for (const career of [1, 151, 1301]) {
			const s = sources(career);
			expect(earnedMedalIds(s).sort()).toEqual(
				medals(s)
					.filter((m) => m.earned)
					.map((m) => m.id)
					.sort()
			);
		}
	});

	test("each have their picture in public/art/medals, and no more", () => {
		const files = readdirSync(ART).map((file) => `art/medals/${file}`);
		expect(files.sort()).toEqual(
			MEDAL_ITEMS.map((m) => medalItemImage(m.id)).sort()
		);
	});
});
