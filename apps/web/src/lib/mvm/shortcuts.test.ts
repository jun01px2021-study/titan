import { describe, expect, test } from "bun:test";

import { actionOf, type KeyPress } from "./shortcuts";

const press = (key: string, more: Partial<KeyPress> = {}): KeyPress => ({
	altKey: false,
	code: "",
	ctrlKey: false,
	key,
	metaKey: false,
	shiftKey: false,
	...more,
});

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

	test("a letter alone, or with Alt, is not one of them", () => {
		expect(actionOf(press("z"))).toBeNull();
		expect(actionOf(press("z", { altKey: true, ctrlKey: true }))).toBeNull();
	});
});
