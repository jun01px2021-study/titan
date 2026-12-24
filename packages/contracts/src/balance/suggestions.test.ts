// The rules of suggested weapon changes (titantf/titan#1706).
import { describe, expect, test } from "bun:test";

import type { BalanceAttribute } from "./lists";
import {
	suggestedChanges,
	suggestionKey,
	votePasses,
	withSuggestion,
} from "./suggestions";

const row = (name: string, value: string): BalanceAttribute => ({
	name,
	value,
});
const FIRE = "fire rate bonus";
const DAMAGE = "damage bonus";
const before = [row(FIRE, "0.4"), row(DAMAGE, "11")];

describe("withSuggestion", () => {
	test("changes, adds and removes only what was suggested", () => {
		const now = [row(FIRE, "0.6"), row(DAMAGE, "11"), row("mod x", "1")];
		expect(
			withSuggestion(before, [row(FIRE, "0.4"), row(DAMAGE, "8")], now)
		).toEqual([row(FIRE, "0.6"), row(DAMAGE, "8"), row("mod x", "1")]);
		expect(withSuggestion(before, [row(FIRE, "0.4")], now)).toEqual([
			row(FIRE, "0.6"),
			row("mod x", "1"),
		]);
		expect(
			withSuggestion(before, [...before, row("clip size bonus", "2")], now)
		).toEqual([...now, row("clip size bonus", "2")]);
	});

	test("puts back a value that somebody took out since", () => {
		expect(
			withSuggestion(before, [row(FIRE, "0.4"), row(DAMAGE, "8")], [])
		).toEqual([row(DAMAGE, "8")]);
	});
});

describe("suggestionKey", () => {
	test("is the same for the same change, whatever else is on the weapon", () => {
		const key = suggestionKey("bat", before, [
			row(DAMAGE, "8.0"),
			row(FIRE, "0.4"),
		]);
		expect(
			suggestionKey("bat", [row("Damage Bonus", "11")], [row(DAMAGE, "8")])
		).toBe(key);
		expect(suggestionKey("club", before, [row(FIRE, "0.4")])).not.toBe(key);
		expect(suggestionKey("bat", before, [row(FIRE, "0.4")])).not.toBe(key);
	});

	test("two texts are the same change only when they are the same text", () => {
		const line = [row("text", "Run!")];
		const key = suggestionKey("1/t_1", line, [row("text", "Walk!")]);
		expect(suggestionKey("1/t_1", line, [row("text", "Walk!")])).toBe(key);
		expect(suggestionKey("1/t_1", line, [row("text", "Hide!")])).not.toBe(key);
		expect(suggestedChanges(line, line)).toEqual([]);
	});

	test("a value written differently is no change", () => {
		expect(
			suggestedChanges(before, [row(FIRE, "0.40"), row(DAMAGE, "11")])
		).toEqual([]);
	});
});

test("a vote needs enough votes and enough of them for it", () => {
	expect(votePasses(9, 0)).toBe(false);
	expect(votePasses(10, 0)).toBe(true);
	expect(votePasses(6, 4)).toBe(true);
	expect(votePasses(59, 41)).toBe(false);
	expect(votePasses(0, 0)).toBe(false);
});
