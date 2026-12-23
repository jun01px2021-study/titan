/**
 * Entering a code on Break the Safe, as plain values: four wheels, each empty
 * or a digit, and the wheel the next digit goes to. The wheels, the on-page
 * keypad, the random button and the list of codes all go through these, so
 * they can never disagree about what a key does.
 */

import { countLabel, padCode } from "./format";

/** The wheels, left to right. */
export const WHEELS = [0, 1, 2, 3] as const;
const LAST = WHEELS.length - 1;

export type Wheel = number | null;

export interface CodeEntry {
	/** The wheel the next digit goes to, 0 to 3. */
	readonly at: number;
	/** What each wheel shows; null while it is empty. */
	readonly digits: readonly Wheel[];
}

export const EMPTY_ENTRY: CodeEntry = {
	at: 0,
	digits: [null, null, null, null],
};

/** Four digits on their own in a longer text ("the code is 0420!"). */
const LONE_CODE = /(?<!\d)\d{4}(?!\d)/u;
const NOT_DIGITS = /\D/gu;
const ONE_DIGIT = /^\d$/u;

const clampWheel = (wheel: number) => Math.max(0, Math.min(LAST, wheel));

function withDigit(entry: CodeEntry, wheel: number, digit: Wheel): CodeEntry {
	return {
		at: entry.at,
		digits: entry.digits.map((old, i) => (i === wheel ? digit : old)),
	};
}

/** Goes to a wheel; past either end it stays on the last one there. */
export function goTo(entry: CodeEntry, wheel: number): CodeEntry {
	const at = clampWheel(wheel);
	return at === entry.at ? entry : { ...entry, at };
}

/** Fills the current wheel and moves on to the next. */
export function typeDigit(entry: CodeEntry, digit: number): CodeEntry {
	return goTo(withDigit(entry, entry.at, digit), entry.at + 1);
}

/** Backspace: empties the current wheel, or steps back when it is empty. */
export function erase(entry: CodeEntry): CodeEntry {
	const wheel =
		entry.digits[entry.at] === null ? clampWheel(entry.at - 1) : entry.at;
	return goTo(withDigit(entry, wheel, null), wheel);
}

/** Turns one wheel a digit up or down, past 9 to 0 and back. */
export function turnWheel(
	entry: CodeEntry,
	wheel: number,
	by: -1 | 1
): CodeEntry {
	// An empty wheel starts at 0 going up and at 9 going down.
	const from = entry.digits[wheel] ?? (by === 1 ? -1 : 10);
	return goTo(withDigit(entry, wheel, (from + by + 10) % 10), wheel);
}

/** Puts a whole code on the wheels. */
export function fillCode(code: number): CodeEntry {
	return { at: LAST, digits: Array.from(padCode(code), Number) };
}

/**
 * Pasted text: a 4-digit code found in it fills every wheel, fewer digits
 * fill from the current wheel on. Null when there is no digit in it.
 */
export function pasteCode(entry: CodeEntry, text: string): CodeEntry | null {
	const digits = LONE_CODE.exec(text)?.[0] ?? text.replace(NOT_DIGITS, "");
	if (digits.length === 0) {
		return null;
	}
	if (digits.length >= WHEELS.length) {
		return fillCode(Number(digits.slice(0, WHEELS.length)));
	}
	return Array.from(digits, Number)
		.slice(0, WHEELS.length - entry.at)
		.reduce(typeDigit, entry);
}

/**
 * A wheel's text changed without a key press we saw (a phone keyboard,
 * dictation): `text` is what the field holds now, old digit included.
 */
export function readField(entry: CodeEntry, text: string): CodeEntry {
	const old = entry.digits[entry.at] ?? null;
	const digits = text.replace(NOT_DIGITS, "");
	const added = old === null ? digits : digits.replace(String(old), "");
	if (added.length > 0) {
		return pasteCode(entry, added) ?? entry;
	}
	return digits.length === 0 && old !== null ? erase(entry) : entry;
}

/** What a key does to the code, or null when the key is not for the wheels. */
export function pressKey(entry: CodeEntry, key: string): CodeEntry | null {
	if (ONE_DIGIT.test(key)) {
		return typeDigit(entry, Number(key));
	}
	switch (key) {
		case "Backspace":
			return erase(entry);
		case "Delete":
			return withDigit(entry, entry.at, null);
		case "ArrowLeft":
			return goTo(entry, entry.at - 1);
		case "ArrowRight":
			return goTo(entry, entry.at + 1);
		case "ArrowUp":
			return turnWheel(entry, entry.at, 1);
		case "ArrowDown":
			return turnWheel(entry, entry.at, -1);
		case "Home":
			return goTo(entry, 0);
		case "End":
			return goTo(entry, LAST);
		default:
			return null;
	}
}

/** How many wheels are still empty. */
export const emptyWheels = (entry: CodeEntry): number =>
	entry.digits.filter((digit) => digit === null).length;

/** The code on the wheels, or null until every wheel has a digit. */
export const codeOf = (entry: CodeEntry): number | null =>
	emptyWheels(entry) > 0 ? null : Number(entry.digits.join(""));

/** The last wheel that got a new digit, so the 3D dial can turn to it. */
export function turnedWheel(
	before: CodeEntry,
	after: CodeEntry
): { digit: number; wheel: number } | null {
	let turned: { digit: number; wheel: number } | null = null;
	for (const wheel of WHEELS) {
		const digit = after.digits[wheel] ?? null;
		if (digit !== null && digit !== before.digits[wheel]) {
			turned = { digit, wheel };
		}
	}
	return turned;
}

/** The wheels read out: "4, 7, empty, empty" (nothing while all are empty). */
export function spokenEntry(entry: CodeEntry, taken: boolean): string {
	if (emptyWheels(entry) === WHEELS.length) {
		return "";
	}
	const digits = entry.digits.map((digit) => digit ?? "empty").join(", ");
	return taken ? `${digits}. Already tried on this safe.` : digits;
}

export interface TryButtonView {
	label: string;
	/** True when pressing it sends the code. */
	ready: boolean;
}

/** What the try button says (its cost stands under this) and if it works. */
export function tryButton({
	cost,
	entry,
	luckycoins,
	taken,
	trying,
}: {
	cost: number;
	entry: CodeEntry;
	luckycoins: number;
	/** Codes that cannot be tried again on this safe. */
	taken: ReadonlySet<number>;
	/** The code on its way to the server, null when none is. */
	trying: number | null;
}): TryButtonView {
	if (trying !== null) {
		return { label: `Trying ${padCode(trying)}`, ready: false };
	}
	if (luckycoins < cost) {
		return { label: "Not enough coins", ready: false };
	}
	const code = codeOf(entry);
	if (code === null) {
		const left = emptyWheels(entry);
		const label =
			left === WHEELS.length
				? "Enter 4 digits"
				: `${countLabel(left, "digit", "digits")} to go`;
		return { label, ready: false };
	}
	if (taken.has(code)) {
		return { label: `${padCode(code)} already tried`, ready: false };
	}
	return { label: `Try ${padCode(code)}`, ready: true };
}
