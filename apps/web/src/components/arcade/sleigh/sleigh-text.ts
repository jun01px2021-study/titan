/**
 * What Smissmas Sleigh Run shows and says over the picture: the numbers, the
 * line for what just happened, and the hints of a first run. No React here.
 */
import type { SleighFinishResult } from "@hype/contracts/sleigh";
import { TREE_Z } from "@hype/contracts/sleigh-engine";
import { comboTimes, PICKUPS } from "@hype/contracts/sleigh-rules";
import type { SleighEvent, SleighGame } from "@hype/contracts/sleigh-state";

import { countLabel, formatNumberFull } from "@/lib/format";

export interface SleighHud {
	/** How much of a boost and of a double-score star is left, 0 to 1. */
	boost: number;
	/** The way to the tree, 0 to 1. */
	done: number;
	hearts: number;
	presents: number;
	score: number;
	shield: boolean;
	star: number;
	/** What a delivery is multiplied by. */
	times: number;
}

/** A share in steps of a twentieth, so the page is not drawn for less. */
const share = (value: number, of: number) => Math.ceil((value / of) * 20) / 20;

export const hudOf = (game: SleighGame): SleighHud => ({
	boost: share(game.boost, PICKUPS.boostTicks),
	done: Math.min(1, Math.round((game.z / TREE_Z) * 200) / 200),
	hearts: game.hearts,
	presents: game.presents,
	score: game.score,
	shield: game.shield,
	star: share(game.star, PICKUPS.starTicks),
	times: comboTimes(game.streak),
});

export const sameHud = (a: SleighHud, b: SleighHud): boolean =>
	(Object.keys(a) as (keyof SleighHud)[]).every((key) => a[key] === b[key]);

/** A short line in the middle of the picture. */
export interface SleighPop {
	text: string;
	tone: "bad" | "good" | "great";
}

const HURTS: Readonly<Record<string, string>> = {
	rocket: "Hit by a rocket",
	stack: "Into the chimney",
	thief: "Into a robot",
	tower: "Into the water tower",
};

const PICKED: Readonly<Record<string, string>> = {
	boost: "Speed boost",
	gift: `+${PICKUPS.giftPresents} present`,
	sack: `+${PICKUPS.sackPresents} presents`,
	shield: "Shield up",
	star: "Double score",
};

function landPop({
	grade,
	load,
	points,
}: SleighEvent & { kind: "land" }): SleighPop | null {
	if (grade === "perfect") {
		return { text: `Perfect! +${formatNumberFull(points)}`, tone: "great" };
	}
	if (grade === "hit") {
		return { text: `+${formatNumberFull(points)}`, tone: "good" };
	}
	if (grade === "wrong") {
		return {
			text:
				load === "coal" ? "They wanted a present" : "Naughty house wants coal",
			tone: "bad",
		};
	}
	return null;
}

/** What an event says, null when the picture says it by itself. */
export function popOf(event: SleighEvent): SleighPop | null {
	switch (event.kind) {
		case "combo":
			return { text: `Combo x${event.times}`, tone: "great" };
		case "dash":
			return { text: "To the tree!", tone: "great" };
		case "empty":
			return { text: "Out of presents", tone: "bad" };
		case "hurt":
			return { text: HURTS[event.by] ?? "Ouch", tone: "bad" };
		case "land":
			return landPop(event);
		case "pickup":
			return { text: PICKED[event.what] ?? "Got it", tone: "good" };
		case "ram":
			return {
				text: `Robot rammed! +${formatNumberFull(event.points)}`,
				tone: "great",
			};
		case "shield":
			return { text: "Shield gone", tone: "bad" };
		case "steal":
			return {
				text: `Robot took ${countLabel(event.lost, "present")}`,
				tone: "bad",
			};
		case "tree":
			return {
				text: `Home! +${formatNumberFull(event.points)}`,
				tone: "great",
			};
		default:
			return null;
	}
}

/** The things a first run explains, one at a time. */
export type SleighHint = "coal" | "drop" | "steer";

/** How far ahead a house is spoken about, in metres. */
const NOTICE = 75;

export interface Learned {
	coal: boolean;
	drop: boolean;
	steer: boolean;
}

/** What to tell a player who is flying for the first time. */
export function hintOf(game: SleighGame, learned: Learned): SleighHint | null {
	if (!learned.steer) {
		return "steer";
	}
	if (learned.coal && learned.drop) {
		return null;
	}
	for (let index = game.next; index < game.items.length; index += 1) {
		const item = game.items[index];
		if (!item || item.z > game.z + NOTICE) {
			break;
		}
		if (item.kind === "naughty" && !learned.coal) {
			return "coal";
		}
	}
	return learned.drop ? null : "drop";
}

/** Where a saved run stands. */
export function placeText({ place }: SleighFinishResult): string | null {
	const parts = [
		place.today ? `#${formatNumberFull(place.today)} today` : null,
		place.season ? `#${formatNumberFull(place.season)} this December` : null,
	].filter(Boolean);
	return parts.length > 0 ? parts.join(" and ") : null;
}
