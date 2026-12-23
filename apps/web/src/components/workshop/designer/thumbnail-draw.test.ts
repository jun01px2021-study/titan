import { describe, expect, test } from "bun:test";
import { designerKind } from "@hype/contracts/workshop-designer";

import {
	qualityChannels,
	sampleLine,
	titleColors,
	WAVE_BARS,
	waveBars,
	wrapWords,
} from "./thumbnail-draw";

/** Every character is 10 px wide. */
const measure = (line: string) => line.length * 10;

describe("waveBars", () => {
	test("the loudest bar fills the height, whatever the volume", () => {
		const samples = new Float32Array(280);
		samples[10] = 0.05;
		samples[150] = -0.02;
		const bars = waveBars(samples);
		expect(bars).toHaveLength(WAVE_BARS);
		expect(Math.max(...bars)).toBe(1);
		expect(bars[1]).toBe(1);
		expect(bars[15]).toBeCloseTo(0.4);
	});

	test("silence and no samples draw no bars with height", () => {
		expect(waveBars(new Float32Array(0))).toEqual([]);
		expect(waveBars(new Float32Array(100)).every((bar) => bar === 0)).toBe(
			true
		);
	});
});

describe("titleColors", () => {
	test("one colour, or every colour of a gradient in order", () => {
		expect(titleColors("4BDEFF")).toEqual(["#4bdeff"]);
		expect(titleColors("sweep 7 FF7A7A FFC36B 9BDD5C")).toEqual([
			"#ff7a7a",
			"#ffc36b",
			"#9bdd5c",
		]);
	});
});

describe("wrapWords", () => {
	test("breaks between words at the width", () => {
		expect(wrapWords("one two three", measure, 80, 3)).toEqual([
			"one two",
			"three",
		]);
	});

	test("cuts what does not fit the line count with an ellipsis", () => {
		const lines = wrapWords("alpha bravo charlie delta echo", measure, 60, 2);
		expect(lines).toHaveLength(2);
		expect(lines[1]?.endsWith("…")).toBe(true);
		expect(lines.every((line) => measure(line) <= 60)).toBe(true);
	});

	test("an empty line has no lines", () => {
		expect(wrapWords("   ", measure, 80, 2)).toEqual([]);
	});
});

describe("sampleLine", () => {
	test("fills the game's {name} and {team} the way the preview does", () => {
		expect(
			sampleLine(designerKind("join-message"), "{name} joined {team}")
		).toBe("Player joined RED");
	});

	test("a prefix divider is shown between a name and a message", () => {
		expect(sampleLine(designerKind("prefix-divider"), ">>")).toBe(
			"Player >> hello"
		);
	});
});

describe("qualityChannels", () => {
	test("gives three 0 to 255 channels, and a grey for an unknown quality", () => {
		for (const quality of ["Common", "Legendary", "nope"]) {
			const channels = qualityChannels(quality);
			expect(channels).toHaveLength(3);
			expect(channels.every((c) => c >= 0 && c <= 255)).toBe(true);
		}
	});
});
