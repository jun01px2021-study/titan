/// <reference types="bun" />
import { describe, expect, test } from "bun:test";
import { withReaction } from "./own-reaction";

const emote = (id: string) => ({ id, image: "", mine: true, name: id });
const group = (id: string, count: number, mine: boolean) => ({
	count,
	emote: emote(id),
	mine,
	reactors: ["Ana"],
});

const add = { emote: emote("a"), reacted: true };
const takeBack = { emote: emote("a"), reacted: false };

describe("withReaction", () => {
	test("adds the viewer to a reaction and takes them back", () => {
		const groups = [group("a", 2, false), group("b", 1, false)];
		const added = withReaction(groups, add);
		expect(added).toEqual([group("a", 3, true), group("b", 1, false)]);
		expect(withReaction(added, takeBack)).toEqual(groups);
	});

	test("starts a new reaction, and drops one nobody is left in", () => {
		const started = withReaction([], add);
		expect(started.map((g) => [g.count, g.mine])).toEqual([[1, true]]);
		expect(withReaction(started, takeBack)).toEqual([]);
	});

	test("changes nothing when the server already has it", () => {
		const mine = [group("a", 2, true)];
		const others = [group("b", 2, false)];
		expect(withReaction(mine, add)).toBe(mine);
		expect(withReaction(others, takeBack)).toBe(others);
	});
});
