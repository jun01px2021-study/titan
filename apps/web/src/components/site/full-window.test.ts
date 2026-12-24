/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import { fillsWindow } from "./full-window";

describe("pages without a free bottom right corner (#1552)", () => {
	test("chat and the full-window games", () => {
		for (const path of ["/chat", "/chat/general", "/arcade/farm"]) {
			expect(fillsWindow(path)).toBe(true);
		}
		for (const game of ["fishing", "fortune", "mine"]) {
			expect(fillsWindow(`/arcade/${game}`)).toBe(true);
		}
	});

	test("the theme designer, whose panel ends in that corner (#1783)", () => {
		expect(fillsWindow("/theme")).toBe(true);
	});

	test("private messages, with the box at the bottom (#249)", () => {
		for (const path of ["/messages", "/messages/76561198000000001"]) {
			expect(fillsWindow(path)).toBe(true);
		}
	});

	test("every other page keeps the plus button", () => {
		for (const path of ["/", "/arcade", "/forum", "/inventory", "/players"]) {
			expect(fillsWindow(path)).toBe(false);
		}
	});
});
