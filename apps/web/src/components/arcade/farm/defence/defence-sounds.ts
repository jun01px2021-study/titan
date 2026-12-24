/**
 * What a fight sounds like: TF2's own sounds (lib/tf2-sounds.ts) for what
 * happened between two pictures of the field (defence-changes.ts). The
 * player's sound setting decides whether any of it is heard.
 */
import { cropX, type FieldEffect } from "@hype/contracts/farm-defence-game";
import type { DefenceRobotId } from "@hype/contracts/farm-defence-rules";

import type { Tf2Sound } from "@/lib/tf2-sounds";
import { ROBOT_LOOKS, type RobotShot } from "./defence-3d-spec";
import type { DefenceChanges } from "./defence-changes";
import type { DefenceView } from "./defence-loop";

/** The shots of a Sentry Squash, by its level. */
const SENTRY: readonly Tf2Sound[] = [
	"sentry-shot",
	"sentry-shot-2",
	"sentry-shot-3",
];

const SHOTS: Readonly<Record<RobotShot, Tf2Sound>> = {
	bullets: "minigun-shot",
	flames: "flame-shot",
	grenade: "grenade-shot",
	rocket: "rocket-shot",
	sniper: "sniper-shot",
	syringe: "syringe-shot",
};

/** What is heard where a throw or a rocket lands. */
const LANDS: Readonly<Partial<Record<FieldEffect["kind"], Tf2Sound>>> = {
	rocket: "explosion",
	soak: "jar-splash",
};

/** Least milliseconds between two of the same sound: a full field would be one
 * long noise. The others wait `GAP_MS`. */
const GAPS: Readonly<Partial<Record<Tf2Sound, number>>> = {
	"crop-hit": 420,
	"flame-shot": 3400,
	"jar-throw": 250,
	"minigun-shot": 3600,
	"sapper-noise": 1800,
	"sentry-shot": 160,
	"sentry-shot-2": 160,
	"sentry-shot-3": 160,
	"sniper-shot": 700,
	"syringe-shot": 300,
};
const GAP_MS = 110;

/** The sounds to have ready before the first wave. */
export const FIRST_SOUNDS: readonly Tf2Sound[] = [
	"build",
	"crop-hit",
	"explosion",
	"robot-break-1",
	"robot-break-2",
	"scatter-shot",
	"sentry-shot",
	"wave-held",
	"wave-start",
];

function effectSound(
	{ from, kind, lane }: FieldEffect,
	{ crops }: DefenceView
): Tf2Sound | null {
	switch (kind) {
		case "barn":
			return "barn-hit";
		case "blast":
			return "explosion";
		case "rocket":
			return "sentry-rocket";
		case "sap":
			return "sapper-noise";
		case "shot": {
			const crop = crops.find(
				({ lane: row, tile }) => row === lane && cropX(tile) === from
			);
			return SENTRY[(crop?.level ?? 1) - 1] ?? "sentry-shot";
		}
		case "soak":
			return "jar-throw";
		default:
			return null;
	}
}

/** What the crops' shots, throws and sparks sound like, and where they land. */
function cropSounds(changes: DefenceChanges, last: DefenceView): Tf2Sound[] {
	return changes.effects.flatMap((effect) => {
		const sound = effectSound(effect, last);
		const lands = LANDS[effect.kind];
		return [...(sound ? [sound] : []), ...(lands ? [lands] : [])];
	});
}

const shotSound = (kind: DefenceRobotId): Tf2Sound =>
	kind === "scout" ? "scatter-shot" : SHOTS[ROBOT_LOOKS[kind].shot];

function breakSound(id: number, kind: DefenceRobotId): Tf2Sound {
	if (kind === "giant") {
		return "giant-break";
	}
	return id % 2 === 0 ? "robot-break-1" : "robot-break-2";
}

/** Everything that is heard on the way from `last` to `next`, once each. */
export function soundsOf(
	changes: DefenceChanges,
	last: DefenceView,
	next: DefenceView
): Tf2Sound[] {
	const heard = new Set<Tf2Sound>([
		...cropSounds(changes, last),
		...changes.attacks.map(({ robot }) => shotSound(robot.kind)),
		...changes.brokenRobots.map(({ id, kind }) => breakSound(id, kind)),
	]);
	const known = new Set(last.robots.map(({ id }) => id));
	const heads: [boolean, Tf2Sound][] = [
		[
			next.crops.some(({ id }) => changes.hurt.has(id)) ||
				changes.brokenCrops.length > 0,
			"crop-hit",
		],
		[
			next.robots.some(({ id, kind }) => kind === "giant" && !known.has(id)),
			"giant-enter",
		],
		[
			changes.breached.length > 0 && next.barn > 0 && next.barn < 3,
			"barn-warning",
		],
		[changes.planted.length > 0, "build"],
		[changes.raised.length > 0, "upgrade"],
		[changes.dug.length > 0, "coins"],
		[changes.started, "wave-start"],
		[changes.held, "wave-held"],
		[changes.lost, "wave-lost"],
	];
	for (const [happened, sound] of heads) {
		if (happened) {
			heard.add(sound);
		}
	}
	return [...heard];
}

/** Plays sounds, but none on the heels of itself. */
export function createDefenceSounds(play: (sound: Tf2Sound) => unknown) {
	const last = new Map<Tf2Sound, number>();
	return (sounds: readonly Tf2Sound[], now: number) => {
		for (const sound of sounds) {
			if (now - (last.get(sound) ?? -1e6) >= (GAPS[sound] ?? GAP_MS)) {
				last.set(sound, now);
				play(sound);
			}
		}
	};
}
