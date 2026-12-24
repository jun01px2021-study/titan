// Rainbow chat colours of a website line (#168). The same lines as in
// tests/test-titan-chat-rainbow.sp, which draws what is typed in game.
import { describe, expect, test } from "bun:test";

import { byteLength } from "@hype/contracts/name-tags";

import { STYLED_LINE_BYTES } from "./mention-draw";
import {
	chatPartsOf,
	paintRainbow,
	rainbowPart,
	withoutRainbow,
} from "./rainbow";

const WHITE = "\u0007FFFFFF";
const RED = "\u0007B8383B";
// biome-ignore lint/suspicious/noControlCharactersInRegex: the colour codes of TF2 chat
const CODE_RE = /\u0007[0-9A-F]{6}|\u0001/gu;

const readable = (line: string) => line.replace(CODE_RE, "");
const codes = (line: string) => line.match(CODE_RE)?.length ?? 0;

describe("paintRainbow", () => {
	test("one colour per letter, spaces keep the one before", () => {
		expect(paintRainbow(`\u0001${rainbowPart(`${WHITE}ab c`)}`, 0)).toBe(
			"\u0001\u0007FF6B6Ba\u000769DB7Cb \u0007C58BFFc"
		);
	});

	test("the text after a part has its own colour", () => {
		expect(
			paintRainbow(`\u0001${rainbowPart(`${RED}Al`)}${WHITE} : hi`, 0)
		).toBe(`\u0001\u0007FF6B6BA\u0007C58BFFl${WHITE} : hi`);
		expect(paintRainbow(`${rainbowPart(`${RED}Al`)} : hi`, 0)).toBe(
			`\u0007FF6B6BA\u0007C58BFFl ${RED}: hi`
		);
	});

	test("a line without rainbow, or with only spaces in it, stays plain", () => {
		expect(paintRainbow(`${RED}Al${WHITE} : hi`, 0)).toBe(
			`${RED}Al${WHITE} : hi`
		);
		expect(paintRainbow(`\u0001${rainbowPart(`${WHITE}  `)}`, 0)).toBe(
			`\u0001${WHITE}  `
		);
	});

	test("a colour inside the text stays, the rainbow goes on after it", () => {
		expect(paintRainbow(rainbowPart(`${WHITE}a ${RED}@Bo${WHITE} b`), 0)).toBe(
			`\u0007FF6B6Ba ${RED}@Bo \u0007C58BFFb`
		);
	});

	test("a code goes only in front of a whole letter", () => {
		expect(
			paintRainbow(rainbowPart(`${WHITE}é\u00A0e\u0301\u{1F44D}\u{1F3FD}`), 0)
		).toBe(
			"\u0007FF6B6Bé\u00A0\u000769DB7Ce\u0301\u0007C58BFF\u{1F44D}\u{1F3FD}"
		);
	});

	test("never more chat lines, never a lost letter", () => {
		for (const word of ["abcdefgh ", "日本語 ", "x", "\u{1F600}"]) {
			for (const before of [0, 20, 60]) {
				for (let count = 1; byteLength(word.repeat(count)) < 460; count += 7) {
					const line = `${rainbowPart(`${RED}Al`)}${WHITE} : ${rainbowPart(
						`${WHITE}${word.repeat(count)}`
					)}`;
					const plain = withoutRainbow(line);
					const drawn = paintRainbow(line, before);
					expect(readable(drawn)).toBe(readable(plain));
					expect(byteLength(drawn)).toBeLessThanOrEqual(STYLED_LINE_BYTES);
					expect(chatPartsOf(drawn, before)).toBeLessThanOrEqual(
						chatPartsOf(plain, before)
					);
				}
			}
		}
	});

	test("wider steps when one colour per letter does not fit", () => {
		const drawn = paintRainbow(
			`\u0001${rainbowPart(`${WHITE}${"abcdefghijklmnopqrstuvwxyz".repeat(2)}`)}`,
			0
		);
		expect(chatPartsOf(drawn, 0)).toBe(1);
		expect(codes(drawn)).toBeGreaterThanOrEqual(26);
		expect(codes(drawn)).toBeLessThan(52);
	});
});

describe("chatPartsOf", () => {
	test("252 bytes in one chat line, a word is not split", () => {
		expect(chatPartsOf("x".repeat(252), 0)).toBe(1);
		expect(chatPartsOf("x".repeat(252), 1)).toBe(2);
		expect(chatPartsOf(`${"x".repeat(200)} ${"y".repeat(100)}`, 0)).toBe(2);
		expect(chatPartsOf(WHITE, 0)).toBe(0);
	});
});
