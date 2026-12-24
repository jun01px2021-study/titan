/**
 * What happened on the field between two pictures of it (defence-loop.ts): who
 * fired, who broke, what was planted. The rules say none of this out loud for
 * a robot's shots, so it is read from how the robots moved. The 3D field and
 * the sounds both go by it.
 */
import {
	cropX,
	type FieldCrop,
	type FieldEffect,
	type FieldRobot,
} from "@hype/contracts/farm-defence-game";
import { DEFENCE } from "@hype/contracts/farm-defence-rules";

import type { DefenceView } from "./defence-loop";

export interface DefenceChanges {
	/** Robots that hit the crop in their way. */
	attacks: { crop: FieldCrop; robot: FieldRobot }[];
	/** Robots that got into the barn. */
	breached: FieldRobot[];
	/** Crops that were destroyed. */
	brokenCrops: FieldCrop[];
	/** Robots that were destroyed, as they last stood. */
	brokenRobots: FieldRobot[];
	/** Crops the player dug up. */
	dug: FieldCrop[];
	/** What the rules show that was not there before. */
	effects: FieldEffect[];
	/** A wave held. */
	held: boolean;
	/** Crops and robots with less health than before. */
	hurt: Set<number>;
	/** The barn is gone. */
	lost: boolean;
	planted: FieldCrop[];
	raised: FieldCrop[];
	/** A wave began. */
	started: boolean;
}

/** The crop a robot stopped at: the nearest one ahead that is not a vine. */
export function cropAhead(
	crops: readonly FieldCrop[],
	robot: Pick<FieldRobot, "lane" | "x">
): FieldCrop | null {
	let near: FieldCrop | null = null;
	for (const crop of crops) {
		if (
			crop.lane === robot.lane &&
			crop.kind !== "vine" &&
			cropX(crop.tile) <= robot.x &&
			(!near || crop.tile > near.tile)
		) {
			near = crop;
		}
	}
	return near;
}

const byId = <T extends { id: number }>(list: readonly T[]) =>
	new Map(list.map((item) => [item.id, item]));

/** Whether the next picture belongs to another run than the last one. */
export const isNewRun = (last: DefenceView | null, next: DefenceView) =>
	!last || last.seed !== next.seed || next.tick < last.tick;

function cropChanges(
	last: DefenceView,
	next: DefenceView,
	effects: readonly FieldEffect[]
) {
	const before = byId(last.crops);
	const after = byId(next.crops);
	const brokenCrops: FieldCrop[] = [];
	const dug: FieldCrop[] = [];
	for (const crop of last.crops) {
		if (after.has(crop.id)) {
			continue;
		}
		const broke = effects.some(
			({ kind, lane, x }) =>
				(kind === "break" || kind === "blast") &&
				lane === crop.lane &&
				x === cropX(crop.tile)
		);
		(broke ? brokenCrops : dug).push(crop);
	}
	return {
		brokenCrops,
		dug,
		planted: next.crops.filter(({ id }) => !before.has(id)),
		raised: next.crops.filter(
			({ id, level }) => level > (before.get(id)?.level ?? level)
		),
	};
}

function robotChanges(
	last: DefenceView,
	next: DefenceView,
	effects: readonly FieldEffect[]
) {
	const after = byId(next.robots);
	const attacks: DefenceChanges["attacks"] = [];
	const breached: FieldRobot[] = [];
	const brokenRobots: FieldRobot[] = [];
	const open = effects
		.filter(({ kind }) => kind === "barn")
		.map(({ lane }) => lane);
	for (const robot of [...last.robots].sort((a, b) => a.x - b.x)) {
		const now = after.get(robot.id);
		if (now) {
			const crop =
				now.x === robot.x && now.wait > robot.wait
					? cropAhead(last.crops, robot)
					: null;
			if (crop) {
				attacks.push({ crop, robot: now });
			}
			continue;
		}
		const way = robot.x < DEFENCE.tile ? open.indexOf(robot.lane) : -1;
		if (way < 0) {
			brokenRobots.push(robot);
		} else {
			open.splice(way, 1);
			breached.push(robot);
		}
	}
	return { attacks, breached, brokenRobots };
}

/** What happened from `last` to `next`, two pictures of the same run. */
export function changesBetween(
	last: DefenceView,
	next: DefenceView
): DefenceChanges {
	const shown = new Set(last.effects.map(({ id }) => id));
	const effects = next.effects.filter(({ id }) => !shown.has(id));
	const health = new Map(
		[...last.crops, ...last.robots].map(({ hp, id }) => [id, hp])
	);
	const hurt = new Set<number>();
	for (const { hp, id } of [...next.crops, ...next.robots]) {
		if (hp < (health.get(id) ?? hp)) {
			hurt.add(id);
		}
	}
	return {
		...cropChanges(last, next, effects),
		...robotChanges(last, next, effects),
		effects,
		held: next.held > last.held,
		hurt,
		lost: next.barn === 0 && last.barn > 0,
		started: last.phase === "break" && next.phase === "wave",
	};
}
