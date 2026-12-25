import { describe, expect, it } from "bun:test";

import { isToldHere, tellHere } from "./told-here";

describe("told here", () => {
	it("holds a type back for as long as a page tells it", () => {
		expect(isToldHere({ type: "jackpot.won" })).toBe(false);
		const first = tellHere(["jackpot.won", "jackpot.lost"]);
		const second = tellHere(["jackpot.won"]);
		expect(isToldHere({ type: "jackpot.won" })).toBe(true);
		expect(isToldHere({ type: "jackpot.refunded" })).toBe(false);
		first();
		expect(isToldHere({ type: "jackpot.won" })).toBe(true);
		expect(isToldHere({ type: "jackpot.lost" })).toBe(false);
		second();
		expect(isToldHere({ type: "jackpot.won" })).toBe(false);
	});

	it("holds back what opens the chat on screen, and nothing else", () => {
		const type = "social.group_message";
		const leave = tellHere(["/messages/guild"]);
		expect(isToldHere({ href: "/messages/guild", type })).toBe(true);
		expect(isToldHere({ href: "/messages/group/1", type })).toBe(false);
		expect(isToldHere({ href: null, type })).toBe(false);
		leave();
		expect(isToldHere({ href: "/messages/guild", type })).toBe(false);
	});
});
