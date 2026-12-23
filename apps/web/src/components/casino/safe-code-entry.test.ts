/// <reference types="bun" />

import { describe, expect, test } from "bun:test";
import {
	type CodeEntry,
	codeOf,
	EMPTY_ENTRY,
	erase,
	fillCode,
	goTo,
	pasteCode,
	pressKey,
	readField,
	spokenEntry,
	tryButton,
	turnedWheel,
	turnWheel,
} from "./safe-code-entry";

/** The wheels after pressing these keys one by one. */
const press = (keys: string[], from: CodeEntry = EMPTY_ENTRY) =>
	keys.reduce((entry, key) => pressKey(entry, key) ?? entry, from);

const NONE: ReadonlySet<number> = new Set();

describe("typing a code", () => {
	test("each digit fills a wheel and moves on", () => {
		expect(press(["4"])).toEqual({ at: 1, digits: [4, null, null, null] });
		expect(press(["4", "7", "1", "9"])).toEqual({
			at: 3,
			digits: [4, 7, 1, 9],
		});
	});

	test("a code is only a code with all four digits, zeros included", () => {
		expect(codeOf(press(["0", "0", "4"]))).toBeNull();
		expect(codeOf(press(["0", "0", "4", "2"]))).toBe(42);
		expect(codeOf(press(["0", "0", "0", "0"]))).toBe(0);
	});

	test("typing on the last wheel replaces its digit", () => {
		expect(codeOf(press(["4", "7", "1", "9", "5"]))).toBe(4715);
	});

	test("Backspace empties a wheel, then goes back", () => {
		const full = press(["4", "7", "1", "9"]);
		const one = erase(full);
		expect(one).toEqual({ at: 3, digits: [4, 7, 1, null] });
		expect(erase(one)).toEqual({ at: 2, digits: [4, 7, null, null] });
		expect(erase(EMPTY_ENTRY)).toEqual(EMPTY_ENTRY);
	});

	test("Delete empties a wheel and stays there", () => {
		const entry = press(["Home", "Delete", "Delete"], fillCode(4719));
		expect(entry).toEqual({ at: 0, digits: [null, 7, 1, 9] });
	});

	test("left, right, Home and End move without changing a digit", () => {
		const full = fillCode(4719);
		expect(press(["ArrowLeft"], full).at).toBe(2);
		expect(press(["ArrowRight"], full).at).toBe(3);
		expect(press(["Home"], full).at).toBe(0);
		expect(press(["Home", "ArrowLeft"], full).at).toBe(0);
		expect(press(["Home", "End"], full)).toEqual(full);
	});

	test("up and down turn the digit past 9 and 0 and stay on the wheel", () => {
		const full = fillCode(9040);
		expect(press(["Home", "ArrowUp"], full).digits).toEqual([0, 0, 4, 0]);
		expect(press(["ArrowDown"], full).digits).toEqual([9, 0, 4, 9]);
		expect(press(["ArrowUp"], full).at).toBe(3);
	});

	test("an empty wheel turns to 0 going up and 9 going down", () => {
		expect(turnWheel(EMPTY_ENTRY, 2, 1)).toEqual({
			at: 2,
			digits: [null, null, 0, null],
		});
		expect(turnWheel(EMPTY_ENTRY, 0, -1).digits[0]).toBe(9);
	});

	test("other keys are left to the page", () => {
		for (const key of ["Tab", "Enter", "a", " ", "F5", "12"]) {
			expect(pressKey(EMPTY_ENTRY, key)).toBeNull();
		}
	});
});

describe("pasting a code", () => {
	test("four digits fill every wheel from the first one", () => {
		expect(pasteCode(goTo(EMPTY_ENTRY, 2), "0420")).toEqual(fillCode(420));
	});

	test("a code is found in a sentence, and spaces or dashes are skipped", () => {
		expect(pasteCode(EMPTY_ENTRY, "try 12 or 0420!")).toEqual(fillCode(420));
		expect(pasteCode(EMPTY_ENTRY, " 4 7-1 9 ")).toEqual(fillCode(4719));
	});

	test("fewer digits fill from the current wheel and never run over", () => {
		expect(pasteCode(goTo(EMPTY_ENTRY, 1), "47")).toEqual({
			at: 3,
			digits: [null, 4, 7, null],
		});
		expect(pasteCode(goTo(fillCode(1111), 2), "479")?.digits).toEqual([
			1, 1, 4, 7,
		]);
	});

	test("text without digits is not a code", () => {
		expect(pasteCode(EMPTY_ENTRY, "hello")).toBeNull();
	});
});

describe("a field changed by a phone keyboard", () => {
	const entry = goTo(fillCode(4719), 1);

	test("a digit next to the old one replaces it", () => {
		expect(readField(entry, "73").digits).toEqual([4, 3, 1, 9]);
		expect(readField(entry, "37").digits).toEqual([4, 3, 1, 9]);
		expect(readField(entry, "77")).toEqual({ at: 2, digits: [4, 7, 1, 9] });
	});

	test("an emptied field empties the wheel, letters do nothing", () => {
		expect(readField(entry, "").digits).toEqual([4, null, 1, 9]);
		expect(readField(entry, "7x")).toEqual(entry);
	});
});

describe("the 3D dial", () => {
	test("follows the last wheel that got a new digit", () => {
		const one = press(["4"]);
		expect(turnedWheel(EMPTY_ENTRY, one)).toEqual({ digit: 4, wheel: 0 });
		expect(turnedWheel(EMPTY_ENTRY, fillCode(4719))).toEqual({
			digit: 9,
			wheel: 3,
		});
	});

	test("stays put when a wheel is emptied or only the place moves", () => {
		const full = fillCode(4719);
		expect(turnedWheel(full, erase(full))).toBeNull();
		expect(turnedWheel(full, goTo(full, 0))).toBeNull();
		expect(turnedWheel(full, EMPTY_ENTRY)).toBeNull();
	});
});

describe("what screen readers hear", () => {
	test("the wheels in order, and that a code is used up", () => {
		expect(spokenEntry(EMPTY_ENTRY, false)).toBe("");
		expect(spokenEntry(press(["4", "7"]), false)).toBe("4, 7, empty, empty");
		expect(spokenEntry(fillCode(42), true)).toBe(
			"0, 0, 4, 2. Already tried on this safe."
		);
	});
});

describe("the try button", () => {
	const base = {
		cost: 5,
		entry: EMPTY_ENTRY,
		luckycoins: 100,
		taken: NONE,
		trying: null,
	};

	test("counts the digits still missing", () => {
		expect(tryButton(base).label).toBe("Enter 4 digits");
		expect(tryButton({ ...base, entry: press(["4", "7"]) }).label).toBe(
			"2 digits to go"
		);
		expect(tryButton({ ...base, entry: press(["4", "7", "1"]) }).label).toBe(
			"1 digit to go"
		);
	});

	test("names the code once it can be tried", () => {
		expect(tryButton({ ...base, entry: fillCode(42) })).toEqual({
			label: "Try 0042",
			ready: true,
		});
	});

	test("is off for a code tried before", () => {
		const view = tryButton({
			...base,
			entry: fillCode(42),
			taken: new Set([42]),
		});
		expect(view.label).toBe("0042 already tried");
		expect(view.ready).toBe(false);
	});

	test("is off without enough lucky coins, and works with exactly enough", () => {
		const entry = fillCode(42);
		expect(tryButton({ ...base, entry, luckycoins: 4 })).toEqual({
			label: "Not enough coins",
			ready: false,
		});
		expect(tryButton({ ...base, entry, luckycoins: 5 }).ready).toBe(true);
	});

	test("is off while a code is being tried", () => {
		const view = tryButton({ ...base, entry: fillCode(42), trying: 4719 });
		expect(view.label).toBe("Trying 4719");
		expect(view.ready).toBe(false);
	});
});
