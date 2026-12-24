import { describe, expect, test } from "bun:test";

import { createTurns, type Player } from "./pose-turns";

function setUp(names: string) {
	const turns = createTurns(2);
	const moving = new Set<string>();
	const players = Object.fromEntries(
		[...names].map((name) => [
			name,
			{
				start: () => moving.add(name),
				stop: () => moving.delete(name),
			} as Player,
		])
	);
	const of = (name: string) => players[name] as Player;
	for (const name of names) {
		turns.join(of(name));
	}
	return { moving: () => [...moving].sort().join(""), of, turns };
}

describe("the turns of the moving tiles", () => {
	test("a few move, the others wait until one leaves the screen", () => {
		const { moving, of, turns } = setUp("abc");
		expect(moving()).toBe("ab");
		turns.leave(of("a"));
		expect(moving()).toBe("bc");
	});

	test("one that has played through lets the next one go", () => {
		const { moving, of, turns } = setUp("abc");
		turns.pass(of("a"));
		expect(moving()).toBe("bc");
		turns.pass(of("b"));
		expect(moving()).toBe("ac");
	});

	test("with none waiting it goes on", () => {
		const { moving, of, turns } = setUp("ab");
		turns.pass(of("a"));
		expect(moving()).toBe("ab");
	});

	test("the one under the pointer goes first; one off the screen never", () => {
		const { moving, of, turns } = setUp("abcd");
		turns.first(of("d"));
		expect(moving()).toBe("bd");
		turns.leave(of("c"));
		turns.first(of("c"));
		expect(moving()).toBe("bd");
	});
});
