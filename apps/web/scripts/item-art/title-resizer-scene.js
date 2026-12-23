// The Title Resizer (titan#1676), built in code on the shared item stage
// (item-art-stage.js) from the parts of the text item props.
//
//   ruler    a yellow carpenter's rule with dark marks and steel ends
//   letters  a big RED "A" and a small BLU one standing on it: the same
//            words, bigger or smaller
import { Group, Path } from "three";
import {
	BLU,
	ball,
	paint,
	polygon,
	put,
	RED,
	roundedRect,
	steel,
} from "./text-prop-parts.js";

/** The rule: its size, its top edge on y = 0. */
const RULE = { d: 0.5, h: 0.4, w: 2.3 };
/** How deep the letters are cut. */
const LETTER = 0.32;

/** A bold block "A", `size` high, its feet on y = 0. */
function letterA(size) {
	const at = (points) => points.map(([x, y]) => [x * size, y * size]);
	const letter = polygon(
		at([
			[-0.5, 0],
			[-0.17, 1],
			[0.17, 1],
			[0.5, 0],
			[0.23, 0],
			[0.165, 0.21],
			[-0.165, 0.21],
			[-0.23, 0],
		])
	);
	const hole = new Path();
	const [first, ...rest] = at([
		[-0.1, 0.42],
		[0, 0.75],
		[0.1, 0.42],
	]);
	hole.moveTo(...first);
	for (const point of rest) {
		hole.lineTo(...point);
	}
	hole.closePath();
	letter.holes.push(hole);
	return letter;
}

function buildRule() {
	const rule = new Group();
	const middle = -RULE.h / 2;
	const yellow = paint("#e0aa3c", 61, { dark: 0.18, light: 0.2, specks: 30 });
	const ink = paint("#33261c", 62, {});
	const metal = steel();
	rule.add(
		put(roundedRect(RULE.w, RULE.h, 0.04, 0, middle), RULE.d, 0.03, yellow)
	);
	// Every fourth mark is a long one.
	for (let i = 0; i <= 16; i += 1) {
		const long = i % 4 === 0 ? 0.24 : 0.13;
		rule.add(
			put(
				roundedRect(0.036, long, 0.008, 0, -0.04 - long / 2),
				0.02,
				0,
				ink,
				-0.88 + i * 0.11,
				0,
				RULE.d
			)
		);
	}
	for (const side of [-1, 1]) {
		const x = side * (RULE.w / 2 - 0.05);
		rule.add(
			put(
				roundedRect(0.2, RULE.h + 0.08, 0.04, 0, middle),
				RULE.d + 0.08,
				0.03,
				metal,
				x,
				0,
				-0.04
			),
			ball(0.04, metal, x, middle, RULE.d + 0.05, 0.6)
		);
	}
	return rule;
}

export const titleResizer = {
	build() {
		const item = new Group();
		const z = (RULE.d - LETTER) / 2;
		item.add(
			buildRule(),
			put(
				letterA(1.42),
				LETTER,
				0.05,
				paint(RED, 63, { specks: 20 }),
				-0.4,
				0.04,
				z
			),
			put(
				letterA(0.72),
				LETTER,
				0.04,
				paint(BLU, 64, { specks: 20 }),
				0.74,
				0.03,
				z
			)
		);
		return item;
	},
	fit: 0.88,
	pose: { x: 0.16, y: -0.42, z: 0 },
};
