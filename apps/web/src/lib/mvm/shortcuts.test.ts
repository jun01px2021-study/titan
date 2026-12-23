import { describe, expect, test } from "bun:test";

import {
	type KeyPress,
	SHORTCUT_GROUPS,
	shortcutOf,
	writtenKeys,
} from "./shortcuts";

const press = (key: string, more: Partial<KeyPress> = {}): KeyPress => ({
	altKey: false,
	code: "",
	ctrlKey: false,
	key,
	metaKey: false,
	shiftKey: false,
	...more,
});

const actionOf = (pressed: KeyPress) => shortcutOf(pressed)?.action ?? null;
const ROWS = SHORTCUT_GROUPS.flatMap(({ rows }) => rows);

describe("shortcuts", () => {
	test("undo and redo, with Ctrl or Cmd", () => {
		expect(actionOf(press("z", { ctrlKey: true }))).toBe("undo");
		expect(actionOf(press("z", { metaKey: true }))).toBe("undo");
		expect(actionOf(press("Z", { ctrlKey: true, shiftKey: true }))).toBe(
			"redo"
		);
		expect(actionOf(press("y", { ctrlKey: true }))).toBe("redo");
	});

	test("copy and cut; paste is the browser's own", () => {
		expect(actionOf(press("c", { ctrlKey: true }))).toBe("copy");
		expect(actionOf(press("x", { metaKey: true }))).toBe("cut");
		expect(actionOf(press("v", { ctrlKey: true }))).toBeNull();
	});

	test("the same place on a keyboard with another alphabet", () => {
		const other = press("я", { code: "KeyZ", ctrlKey: true });
		expect(actionOf(other)).toBe("undo");
	});

	test("with Alt they are the browser's", () => {
		expect(actionOf(press("z", { altKey: true, ctrlKey: true }))).toBeNull();
		expect(actionOf(press("n", { altKey: true }))).toBeNull();
	});

	test("single keys, only without Ctrl or Shift", () => {
		expect(actionOf(press("n"))).toBe("nextWave");
		expect(actionOf(press("w"))).toBe("addWave");
		expect(actionOf(press("Delete"))).toBe("remove");
		expect(actionOf(press("Backspace"))).toBe("remove");
		expect(actionOf(press("Escape"))).toBe("endSelect");
		expect(actionOf(press("z"))).toBeNull();
		expect(actionOf(press("s", { ctrlKey: true }))).toBeNull();
		expect(actionOf(press("Delete", { shiftKey: true }))).toBeNull();
	});

	test("digits and ? wherever the keyboard has them, with Shift or not", () => {
		expect(actionOf(press("3"))).toBe("openWave");
		expect(actionOf(press("3", { shiftKey: true }))).toBe("openWave");
		expect(actionOf(press("0"))).toBeNull();
		expect(actionOf(press("?"))).toBe("help");
		expect(actionOf(press("?", { shiftKey: true }))).toBe("help");
	});

	test("held down, a step repeats and an added wave does not", () => {
		expect(shortcutOf(press("n"))?.repeats).toBe(true);
		expect(shortcutOf(press("w"))?.repeats).toBe(false);
	});
});

describe("the list of shortcuts", () => {
	test("no keys do two things", () => {
		const all = ROWS.flatMap((row) =>
			writtenKeys({ keys: row.keys }, false).map((keys) => keys.join("+"))
		);
		expect(new Set(all).size).toBe(all.length);
	});

	test("keys as they are written, with the Mac's own", () => {
		const redo = ROWS.find((row) => row.action === "redo");
		expect(redo && writtenKeys(redo, false)).toEqual([
			["Ctrl", "Shift", "Z"],
			["Ctrl", "Y"],
		]);
		expect(redo && writtenKeys(redo, true)[1]).toEqual(["⌘", "Y"]);
		const wave = ROWS.find((row) => row.action === "openWave");
		expect(wave && writtenKeys(wave, false)).toEqual([["1"], ["9"]]);
	});
});
