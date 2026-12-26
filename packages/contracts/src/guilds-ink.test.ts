import { describe, expect, it } from "bun:test";

import { GUILD_COLORS, guildInk } from "./guilds-limits";

const light = (hex: string) => {
	const [r = 0, g = 0, b = 0] = [1, 3, 5].map((at) => {
		const part = Number.parseInt(hex.slice(at, at + 2), 16) / 255;
		return part <= 0.040_45 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

const contrast = (one: string, two: string) => {
	const [low = 0, high = 0] = [light(one), light(two)].sort((a, b) => a - b);
	return (high + 0.05) / (low + 0.05);
};

describe("a guild's symbol", () => {
	it("is easy to see on every guild colour", () => {
		for (const color of GUILD_COLORS) {
			expect(contrast(color, guildInk(color))).toBeGreaterThanOrEqual(3);
		}
	});

	it("is dark on yellow and white on red", () => {
		expect(guildInk("#eab308")).toBe("#18181b");
		expect(guildInk("#ef4444")).toBe("#ffffff");
	});
});
