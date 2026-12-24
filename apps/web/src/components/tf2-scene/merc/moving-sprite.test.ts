import { describe, expect, test } from "bun:test";

import { gameTextureSize, movingFrameAt } from "./moving-sprite";

describe("a moving emote", () => {
	test("plays at the game's 30 frames a second and starts again", () => {
		expect(movingFrameAt(0, 5)).toBe(0);
		expect(movingFrameAt(0.05, 5)).toBe(1);
		expect(movingFrameAt(0.15, 5)).toBe(4);
		expect(movingFrameAt(0.18, 5)).toBe(0);
		expect(movingFrameAt(-1, 5)).toBe(0);
		expect(movingFrameAt(9, 1)).toBe(0);
	});

	test("is as large as the game's texture", () => {
		expect(gameTextureSize(96)).toBe(128);
		expect(gameTextureSize(112)).toBe(128);
		expect(gameTextureSize(128)).toBe(128);
		expect(gameTextureSize(200)).toBe(256);
		expect(gameTextureSize(0)).toBe(0);
	});
});
