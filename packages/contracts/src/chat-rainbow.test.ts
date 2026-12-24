// The rainbow of the Titan+ chat colours (#168): whole letters, no colour on
// spaces, and colours that read on TF2's dark chat box.
import { describe, expect, test } from "bun:test";

import {
	CHAT_RAINBOW_STOPS,
	rainbowColour,
	rainbowLetters,
	rainbowRuns,
} from "./chat-rainbow";

/** WCAG contrast of "RRGGBB" on black. */
function contrastOnBlack(hex: string): number {
	const [r = 0, g = 0, b = 0] = [0, 2, 4].map((start) => {
		const part = Number.parseInt(hex.slice(start, start + 2), 16) / 255;
		return part <= 0.040_45 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
	});
	return (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05) / 0.05;
}

describe("rainbowColour", () => {
	test("runs from the first colour to the last", () => {
		expect(rainbowColour(0, 1)).toBe("FF6B6B");
		expect(rainbowColour(0, 2)).toBe("FF6B6B");
		expect(rainbowColour(1, 2)).toBe("C58BFF");
		CHAT_RAINBOW_STOPS.forEach((stop, index) => {
			expect(rainbowColour(index, CHAT_RAINBOW_STOPS.length)).toBe(stop);
		});
	});

	test("every colour reads on black", () => {
		for (let run = 0; run < 60; run += 1) {
			expect(contrastOnBlack(rainbowColour(run, 60))).toBeGreaterThan(6);
		}
	});
});

describe("rainbowLetters", () => {
	test("keeps accents, skin tones and joined emoji with their letter", () => {
		expect(rainbowLetters("e\u0301x")).toEqual(["e\u0301", "x"]);
		expect(rainbowLetters("\u{1F44D}\u{1F3FD}!")).toEqual([
			"\u{1F44D}\u{1F3FD}",
			"!",
		]);
		const pair = "\u{1F468}\u200D\u{1F469}";
		expect(rainbowLetters(`${pair} a`)).toEqual([pair, " ", "a"]);
	});
});

describe("rainbowRuns", () => {
	test("one colour per letter, none for spaces, the text unchanged", () => {
		expect(rainbowRuns("ab c")).toEqual([
			{ color: "#FF6B6B", text: "a" },
			{ color: "#69DB7C", text: "b " },
			{ color: "#C58BFF", text: "c" },
		]);
		expect(rainbowRuns(" a")).toEqual([{ color: "#FF6B6B", text: " a" }]);
		expect(rainbowRuns("")).toEqual([]);
	});
});
