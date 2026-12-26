// The ways to get an item that players find while they play: art pieces (#301)
// and pet eggs (#2001). ./item-ways puts them with the other ways.

import {
	ART_DROPS,
	ART_PATH,
	ART_PIECES_EACH,
	artOfItem,
} from "@hype/contracts/art-pieces";
import type { CatalogWay } from "@hype/contracts/item-catalog-schemas";
import { PET_EGG_ITEM_TYPE } from "@hype/contracts/pets";
import {
	EGG_SOURCE_WORDS,
	EGG_SOURCES,
	eggOneIn,
} from "@hype/contracts/pets/egg-drops";
import { petEggOf } from "@hype/contracts/pets/eggs";

import type { CatalogDoc } from "./view";
import { makeWay } from "./ways";

/** Art pieces drop, a finished artwork is made of its pieces (#301). */
export function artWays(id: unknown): CatalogWay[] {
	const art = artOfItem(id);
	if (!art) {
		return [];
	}
	if (art.piece === null) {
		return [
			makeWay("craft", "Art pieces", {
				detail: `Made from its ${ART_PIECES_EACH} pieces, one of each`,
				href: ART_PATH,
			}),
		];
	}
	return [
		makeWay("drop", "Rounds played to the end", {
			detail: `About one random piece every ${ART_DROPS.minutesPerPiece} minutes of play`,
			href: "/drops",
		}),
		makeWay("drop", "Finished MvM missions", {
			detail: `A random piece 1 time in ${ART_DROPS.mission} with the bonus XP`,
			href: "/drops",
		}),
	];
}

/** Pet eggs found while playing (#2001): how often each source gives this one. */
export function eggWays(doc: CatalogDoc): CatalogWay[] {
	const key = doc.type === PET_EGG_ITEM_TYPE ? petEggOf(doc.function) : null;
	return EGG_SOURCES.flatMap((source) => {
		const oneIn = key && eggOneIn(source, key);
		const { title, when } = EGG_SOURCE_WORDS[source];
		return oneIn
			? [
					makeWay("drop", title, {
						detail: `This egg 1 time in ${oneIn.toLocaleString("en-US")}, ${when}`,
						href: "/drops",
					}),
				]
			: [];
	});
}
