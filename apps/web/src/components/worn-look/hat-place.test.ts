import { describe, expect, test } from "bun:test";
import {
	MINI_HAT_SINK,
	MINI_HATS,
	type MiniHat,
	miniHatTower,
} from "@hype/contracts/mini-hats";
import { GAME_UNIT, type HatSize, type HatStand, placeHat } from "./hat-place";

const STAND: HatStand = { spot: [1, 30, -12], width: 9 };

/** The hat's size as its loaded model would measure. */
const sizeOf = ({ base, height, x, y }: MiniHat): HatSize => ({
	ahead: x * GAME_UNIT,
	base: base * GAME_UNIT,
	height: height * GAME_UNIT,
	side: y * GAME_UNIT,
});

describe("a mini hat on its stand", () => {
	for (const hat of MINI_HATS) {
		const size = sizeOf(hat);
		const { position, scale } = placeHat(size, hat.fit, STAND);
		const [x, y, z] = position;

		test(`${hat.name} has the size and height it has in the game`, () => {
			const [inGame] = miniHatTower([hat], STAND.width);
			expect(scale).toBeCloseTo(inGame?.scale ?? 0, 6);
			expect(y / GAME_UNIT - STAND.spot[1]).toBeCloseTo(inGame?.z ?? 0, 6);
		});

		test(`${hat.name} is over the middle and sunk in a little`, () => {
			expect((x + size.side * scale) / GAME_UNIT).toBeCloseTo(1, 6);
			expect((z + size.ahead * scale) / GAME_UNIT).toBeCloseTo(-12, 6);
			const sunk = STAND.spot[1] - (y + size.base * scale) / GAME_UNIT;
			expect(sunk).toBeCloseTo(MINI_HAT_SINK * hat.height * scale, 6);
		});
	}

	test("a stand twice as wide has a hat twice as big", () => {
		const size: HatSize = { ahead: 0, base: 0, height: 0.2, side: 0 };
		const small = placeHat(size, 0.1, STAND);
		const big = placeHat(size, 0.1, { ...STAND, width: 18 });
		expect(big.scale).toBeCloseTo(small.scale * 2, 6);
	});
});
