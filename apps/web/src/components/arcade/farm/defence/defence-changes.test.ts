import { describe, expect, test } from "bun:test";

import {
	cropX,
	type DefenceMove,
	doMove,
	type FieldCrop,
	type FieldRobot,
	newDefence,
} from "@hype/contracts/farm-defence-game";
import { DEFENCE, defenceTwist } from "@hype/contracts/farm-defence-rules";

import {
	changesBetween,
	cropAhead,
	type DefenceChanges,
	isNewRun,
} from "./defence-changes";
import {
	type DefenceRun,
	type DefenceView,
	playTicks,
	viewOf,
} from "./defence-loop";
import { createDefenceSounds, soundsOf } from "./defence-sounds";

const start = (): DefenceRun => ({
	effects: [],
	game: newDefence(914, defenceTwist(4)),
	orders: [],
});

const crop = (over: Partial<FieldCrop> = {}): FieldCrop => ({
	hp: 100,
	id: 1,
	kind: "squash",
	lane: 0,
	level: 1,
	maxHp: 100,
	tile: 2,
	wait: 0,
	...over,
});

const robot = (over: Partial<FieldRobot> = {}): FieldRobot => ({
	hp: 100,
	id: 9,
	kind: "scout",
	lane: 0,
	maxHp: 100,
	soaked: 0,
	wait: 0,
	x: 3000,
	...over,
});

const EMPTY = viewOf(start());
const view = (over: Partial<DefenceView>): DefenceView => ({
	...EMPTY,
	...over,
});

/** Plays a run to its end and sums up what the changes told. */
function playOut(moves: readonly DefenceMove[]) {
	const run = start();
	for (const move of moves) {
		expect(doMove(run.game, move)).toBe(true);
	}
	const seen: DefenceChanges[] = [];
	let last = viewOf(run);
	while (run.game.phase !== "over") {
		if (run.game.phase === "break") {
			doMove(run.game, { act: "ready" });
		}
		playTicks(run, 1);
		const next = viewOf(run);
		seen.push(changesBetween(last, next));
		last = next;
	}
	return { game: run.game, seen };
}

describe("what happened between two pictures", () => {
	test("a run told by its changes ends as the rules say", () => {
		const { game, seen } = playOut([
			{ act: "plant", crop: "squash", lane: 0, tile: 1 },
			{ act: "plant", crop: "squash", lane: 1, tile: 1 },
			{ act: "plant", crop: "squash", lane: 2, tile: 1 },
			{ act: "plant", crop: "pumpkin", lane: 3, tile: 4 },
			{ act: "plant", crop: "vine", lane: 4, tile: 4 },
		]);
		const sum = (count: (changes: DefenceChanges) => number) =>
			seen.reduce((total, changes) => total + count(changes), 0);
		expect(sum(({ brokenRobots }) => brokenRobots.length)).toBe(game.destroyed);
		expect(sum(({ held }) => Number(held))).toBe(game.held);
		expect(sum(({ lost }) => Number(lost))).toBe(1);
		expect(sum(({ breached }) => breached.length)).toBeGreaterThan(0);
		expect(sum(({ brokenCrops }) => brokenCrops.length)).toBe(
			5 - game.crops.length
		);
		expect(sum(({ dug }) => dug.length)).toBe(0);
		expect(sum(({ attacks }) => attacks.length)).toBeGreaterThan(0);
	});

	test("planted, raised and dug up", () => {
		const one = view({ crops: [crop()] });
		expect(changesBetween(EMPTY, one).planted).toHaveLength(1);
		const raised = view({ crops: [crop({ level: 2 })] });
		expect(changesBetween(one, raised).raised).toHaveLength(1);
		const gone = changesBetween(raised, view({}));
		expect(gone.dug).toHaveLength(1);
		expect(gone.brokenCrops).toHaveLength(0);
	});

	test("a crop that broke was not dug up", () => {
		const broke = changesBetween(
			view({ crops: [crop()] }),
			view({
				effects: [{ from: null, id: 50, kind: "break", lane: 0, x: cropX(2) }],
			})
		);
		expect(broke.brokenCrops).toHaveLength(1);
		expect(broke.dug).toHaveLength(0);
	});

	test("a robot hits the crop ahead of it, never a vine", () => {
		const crops = [
			crop(),
			crop({ id: 2, tile: 0 }),
			crop({ id: 3, kind: "vine", tile: 3 }),
			crop({ id: 4, lane: 1, tile: 3 }),
		];
		expect(cropAhead(crops, robot({ x: 3600 }))?.id).toBe(1);
		const { attacks } = changesBetween(
			view({ crops, robots: [robot()] }),
			view({ crops, robots: [robot({ wait: 10 })] })
		);
		expect(attacks.map((attack) => attack.crop.id)).toEqual([1]);
	});

	test("another run starts over", () => {
		expect(isNewRun(null, EMPTY)).toBe(true);
		expect(isNewRun(EMPTY, view({ tick: 1 }))).toBe(false);
		expect(isNewRun(view({ tick: 9 }), EMPTY)).toBe(true);
		expect(isNewRun(EMPTY, view({ seed: 1 }))).toBe(true);
	});
});

describe("what a fight sounds like", () => {
	const heard = (last: DefenceView, next: DefenceView) =>
		soundsOf(changesBetween(last, next), last, next);

	test("a Sentry Squash sounds like its level", () => {
		const last = view({ crops: [crop({ level: 3 })] });
		const next = view({
			crops: [crop({ level: 3 })],
			effects: [{ from: cropX(2), id: 7, kind: "shot", lane: 0, x: 5000 }],
		});
		expect(heard(last, next)).toEqual(["sentry-shot-3"]);
	});

	test("a giant is heard as it comes in and as it breaks", () => {
		const giant = view({ robots: [robot({ kind: "giant" })] });
		expect(heard(EMPTY, giant)).toEqual(["giant-enter"]);
		expect(heard(giant, EMPTY)).toEqual(["giant-break"]);
	});

	test("a wave starts, holds, and the barn is lost", () => {
		const wave = view({ phase: "wave" });
		expect(heard(EMPTY, wave)).toEqual(["wave-start"]);
		expect(heard(wave, view({ held: 1 }))).toEqual(["wave-held"]);
		expect(heard(wave, view({ barn: 0, phase: "over" }))).toEqual([
			"wave-lost",
		]);
		expect(EMPTY.barn).toBe(DEFENCE.barn);
	});

	test("no sound plays on the heels of itself", () => {
		const played: string[] = [];
		const play = createDefenceSounds((sound) => played.push(sound));
		play(["sentry-shot", "explosion"], 1000);
		play(["sentry-shot"], 1050);
		play(["sentry-shot"], 1300);
		expect(played).toEqual(["sentry-shot", "explosion", "sentry-shot"]);
	});
});
