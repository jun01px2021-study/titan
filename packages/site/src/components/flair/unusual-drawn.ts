// The Unusual effects we drew ourselves (#1837) on an avatar (#1897): the flat
// drawings of tf-stage, cut to the box an avatar gives an effect. Loaded only
// for an avatar on screen that may move; apps/web/scripts/unusual-art
// draws the stills with it.
import type { DrawnEffect } from "@hype/contracts/drawn-effects";
import {
	AVATAR_IN_BOX,
	createUnusual,
	startTicking,
	type UnusualEffect,
} from "@hype/tf-stage";

import { unusualCanvas } from "./unusual-canvas";

const { left, size, top } = AVATAR_IN_BOX;
/** The drawings are made for a large box and reach past the one of an avatar,
 * whose edges fade: they are drawn this many times smaller, round the crown. */
const ROOM = 1.3;
/** .flair-unusual of flair-avatar.css (140% by 80% of the avatar, the top of
 * the avatar 37% of its size down), in the units of the drawings. */
const CROP = {
	height: size * 0.8 * ROOM,
	left: left + size * (0.5 - 0.7 * ROOM),
	top: top - size * 0.37 * ROOM,
	width: size * 1.4 * ROOM,
};

/** The second of the still, when the effect shows best. It plays on from there. */
const START: Record<DrawnEffect, number> = {
	"arrow-practice": 1.5,
	"bread-teleport": 0.4,
	"circling-doves": 1,
	"circling-sandvich": 1,
	"contested-points": 1,
	"falling-paperwork": 1.5,
	"foul-balls": 1.2,
	"ghost-conga": 1,
	"hats-on-hats": 0.2,
	"open-jar": 1.2,
	"payload-lap": 1,
	"pocket-sentry": 0.4,
	"pumpkin-committee": 1,
	"rocket-crossfire": 1,
	"sticky-halo": 0.3,
	"tiny-abduction": 3.3,
	"unboxing-loop": 3,
};
const STEP = 1 / 30;

/** The effect at the moment of its still. */
function begin(name: DrawnEffect): UnusualEffect {
	const effect = createUnusual(name);
	for (let i = Math.round(START[name] / STEP); i > 0; i -= 1) {
		effect.step(STEP);
	}
	return effect;
}

function paint(canvas: HTMLCanvasElement, effect: UnusualEffect) {
	const ink = canvas.getContext("2d");
	const { height, width } = canvas;
	if (!(ink && width > 0 && height > 0)) {
		return;
	}
	const [x, y] = [width / CROP.width, height / CROP.height];
	ink.setTransform(1, 0, 0, 1, 0, 0);
	ink.clearRect(0, 0, width, height);
	ink.setTransform(x, 0, 0, y, -CROP.left * x, -CROP.top * y);
	effect.back(ink);
	effect.front(ink);
}

/** Draws the still of the effect on `canvas`, as large as the canvas is. */
export const drawStill = (canvas: HTMLCanvasElement, name: DrawnEffect) =>
	paint(canvas, begin(name));

/** The effect for a film of it (unusual-recorder.ts): `draw` moves it on to
 * the given second and draws it on `canvas`. */
export function openDrawn(canvas: HTMLCanvasElement, name: DrawnEffect) {
	const effect = begin(name);
	let now = 0;
	return {
		close: () => undefined,
		draw: (second: number) => {
			effect.step(second - now);
			now = second;
			paint(canvas, effect);
		},
	};
}

/** Plays the effect in `box` until the returned function is called. */
export function playDrawn(box: HTMLElement, name: DrawnEffect): () => void {
	const { canvas, drop, show } = unusualCanvas(box);
	const effect = begin(name);
	paint(canvas, effect);
	show();
	const stop = startTicking((dt) => {
		effect.step(dt);
		paint(canvas, effect);
	});
	return () => {
		stop();
		drop();
	};
}
