/**
 * Smissmas Sleigh Run without WebGL and in low performance mode: the same
 * street, drawn as flat shapes on a 2D canvas. It stands in for
 * sleigh-3d-world.ts behind the same SleighPainter, so the game plays the same.
 */

import type { SleighItem } from "@hype/contracts/sleigh-course";
import { aimAt, landingZ, TREE_Z } from "@hype/contracts/sleigh-engine";
import { SLEIGH } from "@hype/contracts/sleigh-rules";
import type { SleighGame } from "@hype/contracts/sleigh-state";

import { hash, type SignKind, signCanvas } from "./sleigh-3d-art";
import {
	ABOVE,
	BACK,
	block,
	disc,
	GROUND,
	house,
	type Paint,
	place,
	RED,
	SEES,
	sky,
	TINTS,
	type View,
	WARM,
} from "./sleigh-flat-shapes";
import {
	giftsFlown,
	type SleighPainter,
	type SleighShot,
	spotOf,
} from "./sleigh-painter";

export function createSleighFlat(canvas: HTMLCanvasElement): SleighPainter {
	const paint = canvas.getContext("2d");
	if (!paint) {
		throw new Error("No 2D canvas");
	}
	const signs = Object.fromEntries(
		(["boost", "coal", "present", "shield", "star"] as const).map((kind) => [
			kind,
			signCanvas(kind),
		])
	) as Record<SignKind, HTMLCanvasElement>;
	const view: View = {
		eye: { x: 0, y: 0, z: 0 },
		height: 1,
		lens: 1,
		width: 1,
	};
	let elapsed = 0;
	/** Rings where something landed: when, where and in what colour. */
	let marks: { at: number; colour: string; x: number; z: number }[] = [];

	function sign(kind: SignKind, x: number, y: number, z: number, size: number) {
		const at = place(view, x, y, z);
		const wide = size * at.big;
		paint?.drawImage(signs[kind], at.x - wide / 2, at.y - wide / 2, wide, wide);
	}

	function chimney(ink: Paint, item: SleighItem, done: boolean) {
		const bad = item.kind === "naughty";
		house(ink, view, {
			seed: item.z,
			top: -2.2,
			wide: 8,
			x: item.x,
			z: item.z,
		});
		block(ink, view, item, 1.6, [-2.2, 0], "#7c4a3c");
		if (done) {
			return;
		}
		ink.globalAlpha = 0.4;
		block(ink, view, item, 2.2, [0, 10], bad ? RED : WARM);
		ink.globalAlpha = 1;
		sign(bad ? "coal" : "present", item.x, 2.5, item.z, 2);
	}

	function thief(ink: Paint, spot: { x: number; y: number; z: number }) {
		const { x, z } = spot;
		const y = spot.y + Math.sin(elapsed * 3.4 + z) * 0.2;
		disc(ink, view, { x: x - 0.45, y: y - 1.2, z }, 0.35, "#ff9a30");
		disc(ink, view, { x: x + 0.45, y: y - 1.2, z }, 0.35, "#ff9a30");
		block(ink, view, { x, z }, 1.5, [y - 0.9, y + 0.5], "#7d8796");
		block(ink, view, { x, z }, 1, [y + 0.6, y + 1.4], "#98a3b3");
		disc(ink, view, { x: x - 0.22, y: y + 1, z }, 0.14, "#7fe3ff");
		disc(ink, view, { x: x + 0.22, y: y + 1, z }, 0.14, "#7fe3ff");
	}

	function treat(ink: Paint, { kind, x, y, z }: SleighItem) {
		if (kind === "gift") {
			sign("present", x, y, z, 1.1);
		} else if (kind === "sack") {
			disc(ink, view, { x, y, z }, 1.5, WARM, 0.5);
			sign("present", x, y, z, 2.4);
		} else if (kind === "boost" || kind === "shield" || kind === "star") {
			const tint = { boost: "#57e07a", shield: "#58b8ff", star: "#ffc93f" }[
				kind
			];
			disc(ink, view, { x, y, z }, 1.5, tint, 0.65);
			sign(kind, x, y, z, 1.9);
		}
	}

	function drawItem(ink: Paint, game: SleighGame, index: number) {
		const at = game.items[index] as SleighItem;
		const { kind, x, z } = at;
		const done = Boolean(game.spent[index]);
		const lamp = Math.sin(elapsed * 7 + z) > -0.2 ? 1 : 0.3;
		switch (kind) {
			case "chimney":
			case "naughty":
				chimney(ink, at, done);
				break;
			case "stack":
				house(ink, view, { seed: z, top: -3.4, wide: 8, x, z });
				block(ink, view, at, 2.6, [-3.4, 4.1], "#6d3a35");
				disc(ink, view, { x, y: 4.4, z }, 0.7, RED, lamp);
				break;
			case "tower":
				for (const leg of [-1.6, 1.6]) {
					block(ink, view, { x: x + leg, z }, 0.35, [GROUND, 3], "#3a2c2c");
				}
				block(ink, view, at, 5, [2, 8], "#8a5a3c");
				disc(ink, view, { x, y: 9, z }, 0.8, RED, lamp);
				break;
			case "turret":
				house(ink, view, { seed: z, top: -2.8, wide: 8, x, z });
				block(ink, view, at, 1.8, [-2.8, -0.4], "#8b919c");
				disc(ink, view, { x, y: 0, z }, 0.6, RED, lamp);
				break;
			case "thief":
				if (!done && game.thieves.every((other) => other.item !== index)) {
					thief(ink, at);
				}
				break;
			default:
				if (!done) {
					treat(ink, at);
				}
		}
	}

	/** Rows of houses on both sides of the street. */
	function rows(ink: Paint, z: number) {
		const row = Math.round(z / 13);
		for (const side of [-1, 1]) {
			house(ink, view, {
				seed: row * 2 + side,
				top: -4.6 + hash(row, side) * 4,
				wide: 9,
				x: side * (17 + hash(row, side + 9) * 5),
				z,
			});
		}
	}

	function tree(ink: Paint, shot: SleighShot) {
		const z = TREE_Z + 26;
		if (z - view.eye.z > 420) {
			return;
		}
		for (let tier = 0; tier < 5; tier += 1) {
			const low = GROUND + 3 + tier * 5.4;
			const half = 11 - tier * 2;
			const foot = place(view, -half, low, z);
			const right = place(view, half, low, z);
			const peak = place(view, 0, low + 9, z);
			ink.fillStyle = tier % 2 === 0 ? "#2c6e46" : "#347f51";
			ink.beginPath();
			ink.moveTo(foot.x, foot.y);
			ink.lineTo(peak.x, peak.y);
			ink.lineTo(right.x, right.y);
			ink.fill();
			for (let bulb = 0; bulb < 6; bulb += 1) {
				const on = Math.sin(elapsed * 4 + bulb * 2 + tier) > -0.3 ? 1 : 0.35;
				disc(
					ink,
					view,
					{ x: ((bulb - 2.5) / 3) * half * 0.8, y: low + 0.8, z: z - 0.1 },
					0.5,
					TINTS[(bulb + tier) % TINTS.length] ?? WARM,
					on
				);
			}
		}
		sign("star", 0, GROUND + 35, z, 7);
		const flown = giftsFlown(shot);
		for (let gift = 0; gift < Math.min(flown, 25); gift += 1) {
			sign("present", (hash(gift, 1) - 0.5) * 16, GROUND + 1, z - 2, 2.4);
		}
	}

	function sleigh(
		ink: Paint,
		game: SleighGame,
		at: { x: number; y: number; z: number }
	) {
		const blink = game.safe > 0 && Math.floor(elapsed * 10) % 2 === 0;
		ink.globalAlpha = blink ? 0.45 : 1;
		for (const side of [-0.85, 0.85]) {
			const deer = { x: at.x + side, z: at.z + 3.4 };
			block(ink, view, deer, 0.8, [at.y - 0.6, at.y + 0.5], "#7a4a2f");
			block(ink, view, deer, 0.55, [at.y + 0.5, at.y + 1.1], "#8d5a3b");
			block(
				ink,
				view,
				{ x: deer.x - 0.4, z: deer.z },
				0.12,
				[at.y + 1, at.y + 1.7],
				"#d9c39a"
			);
			block(
				ink,
				view,
				{ x: deer.x + 0.4, z: deer.z },
				0.12,
				[at.y + 1, at.y + 1.7],
				"#d9c39a"
			);
		}
		const load = Math.min(10, game.presents);
		for (let box = load - 1; box >= 0; box -= 1) {
			const high = at.y + 0.2 + Math.floor(box / 5) * 0.46;
			block(
				ink,
				view,
				{ x: at.x - 1.04 + (box % 5) * 0.52, z: at.z + 0.2 },
				0.46,
				[high, high + 0.44],
				TINTS[box % TINTS.length] ?? TINTS[0]
			);
		}
		block(ink, view, at, 2.9, [at.y - 0.75, at.y + 0.25], "#a3322c");
		block(ink, view, at, 3.1, [at.y + 0.15, at.y + 0.3], "#e8b84a");
		block(
			ink,
			view,
			{ x: at.x - 1.1, z: at.z },
			0.2,
			[at.y - 1.2, at.y - 0.75],
			"#e8b84a"
		);
		block(
			ink,
			view,
			{ x: at.x + 1.1, z: at.z },
			0.2,
			[at.y - 1.2, at.y - 0.75],
			"#e8b84a"
		);
		ink.globalAlpha = 1;
		if (game.shield && game.phase !== "over") {
			disc(ink, view, at, 2.4, "#7cc8ff", 0.2);
		}
	}

	/** The ring where a present would land. */
	function ring(ink: Paint, game: SleighGame, x: number) {
		if (game.phase !== "route") {
			return;
		}
		const z = landingZ(game);
		const aim = aimAt(game, x, z);
		const spot = place(view, x, 0, z);
		const tint = { hit: "#6df08a", perfect: "#ffd34d" };
		ink.strokeStyle = aim ? tint[aim.grade] : "#ffffff";
		ink.lineWidth = aim ? 5 : 3;
		ink.beginPath();
		ink.ellipse(
			spot.x,
			spot.y,
			1.3 * spot.big,
			0.55 * spot.big,
			0,
			0,
			Math.PI * 2
		);
		ink.stroke();
	}

	function flying(ink: Paint, game: SleighGame) {
		for (const { from, item: into, load, lands, thrown, x, z } of game.drops) {
			const k = Math.min(1, (game.tick - thrown) / Math.max(1, lands - thrown));
			sign(
				load,
				from.x + (x - from.x) * k,
				from.y + (into < 0 ? -2 : 0) * k - from.y * k * k,
				from.z + (z - from.z) * k,
				1.2
			);
		}
		for (const rocket of game.rockets) {
			const k = Math.min(
				1,
				(game.tick - rocket.fired) / Math.max(1, rocket.lands - rocket.fired)
			);
			const x = rocket.from.x + (rocket.x - rocket.from.x) * k;
			const z = rocket.from.z + (game.z - rocket.from.z) * k;
			disc(ink, view, { x, y: rocket.y * k, z }, 0.5, "#ff8a2a");
			disc(ink, view, { x, y: rocket.y * k, z }, 0.25, "#fff2c0");
			disc(
				ink,
				view,
				{ x: rocket.x, y: rocket.y, z: game.z },
				1.7 * (1.6 - k * 0.6),
				RED,
				0.3
			);
		}
		for (const { item: index, x, y } of game.thieves) {
			thief(ink, { x, y, z: game.items[index]?.z ?? 0 });
		}
	}

	function landings(ink: Paint, { events }: SleighShot) {
		for (const event of events) {
			if (event.kind === "land") {
				const colour =
					event.grade === "hit" || event.grade === "perfect" ? "#ffe08a" : RED;
				marks.push({ at: elapsed, colour, x: event.x, z: event.z });
			}
		}
		marks = marks.filter(
			({ at, z }) => elapsed - at < 0.5 && z > view.eye.z + 5
		);
		for (const { at, colour, x, z } of marks) {
			const age = (elapsed - at) / 0.5;
			disc(
				ink,
				view,
				{ x, y: 0.4, z },
				0.8 + age * 2.4,
				colour,
				0.6 * (1 - age)
			);
		}
	}

	/** Everything on the street, the farthest first. */
	function street(ink: Paint, { game }: SleighShot) {
		const things: { draw: () => void; z: number }[] = [];
		for (
			let row = Math.ceil((view.eye.z + 3) / 13);
			row * 13 < view.eye.z + SEES;
			row += 1
		) {
			if (row * 13 < SLEIGH.routeLength + 60) {
				things.push({ draw: () => rows(ink, row * 13), z: row * 13 });
			}
		}
		for (
			let index = Math.max(0, game.next - 5);
			index < game.items.length;
			index += 1
		) {
			const { z } = game.items[index] as SleighItem;
			if (z > view.eye.z + SEES) {
				break;
			}
			if (z > view.eye.z + 1) {
				things.push({ draw: () => drawItem(ink, game, index), z });
			}
		}
		for (const { draw } of things.sort((a, b) => b.z - a.z)) {
			draw();
		}
	}

	return {
		dispose: () => {
			marks = [];
		},
		frame(width, height) {
			const sharp = Math.min(window.devicePixelRatio, 1.5);
			view.width = Math.max(1, width);
			view.height = Math.max(1, height);
			view.lens = Math.min(view.width * 1.05, view.height * 0.95);
			canvas.width = Math.round(view.width * sharp);
			canvas.height = Math.round(view.height * sharp);
			paint.setTransform(sharp, 0, 0, sharp, 0, 0);
		},
		paint(shot) {
			const { game } = shot;
			elapsed += shot.dt;
			const at = spotOf(shot);
			view.eye = {
				x: at.x * 0.85,
				y: Math.max(-2, at.y * 0.75) + ABOVE,
				z: at.z - BACK - Math.min(6, shot.ended * 3),
			};
			sky(paint, view);
			tree(paint, shot);
			street(paint, shot);
			ring(paint, game, at.x);
			flying(paint, game);
			landings(paint, shot);
			sleigh(paint, game, at);
		},
	};
}
