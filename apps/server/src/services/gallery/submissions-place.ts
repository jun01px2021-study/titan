// Where a screenshot submission goes: the We Are Titan wall, or the gallery on
// the page of its map (#426). Everything that differs between the two is here:
// the set its files and row are stored under, the map it needs, and the words
// for the player and the staff log. Videos (#1141) go on the wall only.
import {
	GALLERY_SUBMISSION_ERROR_CODES as CODES,
	GALLERY_MY_SUBMISSIONS_HREF,
	type GalleryPlace,
	galleryMapHref,
} from "@hype/contracts/gallery-submissions";

import { findMap } from "../maps/detail";
import { mapKey } from "../maps/keys";
import { GallerySubmissionError } from "./submissions-picture";

/** What a stored row says about its place; old rows have none. */
interface Placed {
	map?: string | null;
	place?: GalleryPlace | null;
	/** Set on a video. */
	video?: object | null;
}

/** What the player and staff read it called. */
export const nounOf = (row: Placed): "screenshot" | "video" =>
	row.video ? "video" : "screenshot";

export const placeOf = (row: Placed): GalleryPlace =>
	row.place === "map" ? "map" : "wall";

/** The gallery set (`gallery/<set>/`) of what is accepted for `place`. */
export const setOfPlace = (place: GalleryPlace): "maps" | "weare" =>
	place === "map" ? "maps" : "weare";

/**
 * The map to keep with a screenshot. For the wall it is a label, kept as it
 * was sent. A map's gallery needs one we know (422 otherwise), by the
 * lower-case name every map record has.
 */
export async function mapForPlace(
	place: GalleryPlace,
	map: string | undefined
): Promise<string | undefined> {
	if (place === "wall") {
		return map;
	}
	const found = map ? await findMap(map) : null;
	if (!found) {
		throw new GallerySubmissionError(
			422,
			CODES.unknownMap,
			map
				? `There is no map called ${map} here.`
				: "Pick the map this screenshot shows."
		);
	}
	return mapKey(found.map.name);
}

interface PlaceWords {
	/** The notification of an accepted one, and where it links. */
	accepted: { href: string; message: string };
	/** For the staff log: "took ... <off>". */
	off: string;
	/** For the staff log: "accepted ... <onto>". */
	onto: string;
	/** The notification of a rejected one, before the reason. */
	rejected: { href: string; message: string };
	/** Taking back one that is public, or about to be. */
	stays: { accepted: string; accepting: string };
}

/** The words for a submission of `row`. */
export function wordsFor(row: Placed): PlaceWords {
	const { map } = row;
	if (placeOf(row) === "map" && map) {
		return {
			accepted: {
				href: galleryMapHref(map),
				message: `Your screenshot is in the gallery of ${map} now.`,
			},
			off: `out of the gallery of ${map}`,
			onto: `into the gallery of ${map}`,
			rejected: {
				href: galleryMapHref(map, "my-submissions"),
				message: `Your screenshot was not added to the gallery of ${map}.`,
			},
			stays: {
				accepted:
					"This screenshot is in the map's gallery. Ask staff if you want it taken down.",
				accepting:
					"Staff are adding this screenshot to the map's gallery right now.",
			},
		};
	}
	const noun = nounOf(row);
	return {
		accepted: {
			href: GALLERY_MY_SUBMISSIONS_HREF,
			message: `Your ${noun} is on the We Are Titan wall now.`,
		},
		off: "off the weare wall",
		onto: "onto the weare wall",
		rejected: {
			href: GALLERY_MY_SUBMISSIONS_HREF,
			message: `Your ${noun} was not added to the wall.`,
		},
		stays: {
			accepted: `This ${noun} is on the wall. Ask staff if you want it taken down.`,
			accepting: `Staff are adding this ${noun} to the wall right now.`,
		},
	};
}
