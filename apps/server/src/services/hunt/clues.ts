// Where a card of The Hunt is, told bit by bit: the kind of map at once, the
// map after 6 minutes, the part of the map after 12. Never the server: players
// have to look for it.
import {
	HUNT_CLUE_KINDS,
	HUNT_CLUE_MINUTES,
	type HuntClue,
	type HuntClueKind,
} from "@hype/contracts/hunt";
import {
	MAP_MODE_LABEL,
	type MapMode,
	modeOfMap,
} from "@hype/contracts/maps-limits";
import type { HuntCardPlaced } from "@hype/game-contract";

import { MINUTE_MS } from "./hunts";

const WORKSHOP_END_RE = /\.ugc\d+$/iu;

/** "cp_orange" of "workshop/cp_orange.ugc123". */
export const plainMap = (map: string): string =>
	(map.split("/").at(-1) ?? map).replace(WORKSHOP_END_RE, "");

/** Maps where the plugin hides no card: no rounds, no fighting, or a mode with its own rules (MvM too). */
const NO_CARDS: readonly MapMode[] = [
	"bhop",
	"boss",
	"chill",
	"deathrun",
	"dodgeball",
	"jailbreak",
	"jump",
	"mvm",
	"other",
	"prophunt",
	"slender",
	"surf",
	"vsh",
	"zi",
	"zombies",
];

export const canHide = (map: string): boolean =>
	map !== "" && !NO_CARDS.includes(modeOfMap(plainMap(map)));

const SIDE_TEXT: Record<HuntCardPlaced["side"], string> = {
	blu: "on the BLU side",
	middle: "in the middle of the map",
	none: "somewhere on the map",
	red: "on the RED side",
};
const NEAR_TEXT: Record<HuntCardPlaced["near"], string | null> = {
	cart: "near the cart or its track",
	flag: "near the intel",
	none: null,
	pickup: "near a health or ammo pack",
	point: "near a control point",
	spawn: "not far from a spawn room",
};

/** "On the RED side, inside, near the intel." */
export function areaText(
	p: Pick<HuntCardPlaced, "cover" | "near" | "side">
): string {
	const text = [SIDE_TEXT[p.side], p.cover, NEAR_TEXT[p.near]]
		.filter(Boolean)
		.join(", ");
	return `${text.charAt(0).toUpperCase()}${text.slice(1)}.`;
}

export interface CluePlace {
	area?: string | null;
	confirmedAt?: Date | null;
	map: string;
}

const clueText = (kind: HuntClueKind, place: CluePlace): string | null => {
	const map = plainMap(place.map);
	if (kind === "mode") {
		return `On a ${MAP_MODE_LABEL[modeOfMap(map)]} map`;
	}
	return kind === "map" ? `The map is ${map}` : (place.area ?? null);
};

/** What players may know now, and when they learn more. */
export function cluesOf(
	place: CluePlace,
	now: Date
): { clues: HuntClue[]; nextClueAt: Date | null } {
	const start = place.confirmedAt?.getTime();
	if (start === undefined) {
		return { clues: [], nextClueAt: null };
	}
	const all = HUNT_CLUE_KINDS.flatMap((kind) => {
		const text = clueText(kind, place);
		return text
			? [{ at: start + HUNT_CLUE_MINUTES[kind] * MINUTE_MS, kind, text }]
			: [];
	});
	const next = all.find(({ at }) => at > now.getTime());
	return {
		clues: all
			.filter(({ at }) => at <= now.getTime())
			.map(({ kind, text }) => ({ kind, text })),
		nextClueAt: next ? new Date(next.at) : null,
	};
}
