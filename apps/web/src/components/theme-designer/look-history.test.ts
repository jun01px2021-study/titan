/// <reference types="bun" />
import { expect, test } from "bun:test";
import type { ThemeLook } from "@hype/contracts/theme-look";

import { SITE_COLORS } from "./design-model";
import { LookHistory } from "./look-history";

const look = (angle: number): ThemeLook => ({
	...SITE_COLORS,
	motion: "none",
	pieces: {},
	scene: {
		angle,
		day: { from: "#ffffff", to: "#eeeeee" },
		kind: "blend",
		night: { from: "#000000", to: "#111111" },
	},
});
const [first, second, third] = [look(1), look(2), look(3)] as const;

test("undo goes back step by step, and redo returns", () => {
	const history = new LookHistory();
	expect(history.go("undo", first)).toBeNull();
	history.changed(first, 0);
	history.changed(second, 5000);
	expect(history.go("undo", third)).toBe(second);
	expect(history.go("undo", second)).toBe(first);
	expect(history.ways).toEqual({ redo: true, undo: false });
	expect(history.go("redo", first)).toBe(second);
	expect(history.go("redo", second)).toBe(third);
	expect(history.ways).toEqual({ redo: false, undo: true });
});

test("one drag of a slider is one step", () => {
	const history = new LookHistory();
	history.changed(first, 1000);
	history.changed(second, 1100);
	expect(history.go("undo", third)).toBe(first);
	expect(history.ways.undo).toBe(false);
});

test("a step that ended does not take in the next change (#1887)", () => {
	const history = new LookHistory();
	history.changed(first, 1000);
	history.endStep();
	history.changed(second, 1010);
	expect(history.go("undo", third)).toBe(second);
	expect(history.go("undo", second)).toBe(first);
});

test("a change after an undo is a step of its own and ends redo", () => {
	const history = new LookHistory();
	history.changed(first, 1000);
	history.go("undo", second);
	history.changed(first, 1050);
	expect(history.ways).toEqual({ redo: false, undo: true });
	expect(history.go("undo", third)).toBe(first);
});
