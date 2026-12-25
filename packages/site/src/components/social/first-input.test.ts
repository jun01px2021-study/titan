import { describe, expect, test } from "bun:test";

import { firstInput } from "./first-input";

/** A page whose input is made by hand; a real one marks a person's itself. */
function page() {
	const listeners = new Map<string, (event: Event) => void>();
	return {
		addEventListener: (type: string, listener: unknown) => {
			listeners.set(type, listener as (event: Event) => void);
		},
		input: (type: string, isTrusted = true) =>
			listeners.get(type)?.({ isTrusted } as Event),
		listening: () => listeners.size,
		removeEventListener: (type: string) => {
			listeners.delete(type);
		},
	};
}

describe("views wait for a person (#2095)", () => {
	test("nothing is sent before the first input, then all of it once", () => {
		const target = page();
		const sent: string[] = [];
		const whenUsed = firstInput(target, () => false);
		whenUsed(() => sent.push("profile"));
		whenUsed(() => sent.push("posts"));
		expect(sent).toEqual([]);
		target.input("pointermove");
		expect(sent).toEqual(["profile", "posts"]);
		expect(target.listening()).toBe(0);
		whenUsed(() => sent.push("next profile"));
		expect(sent).toEqual(["profile", "posts", "next profile"]);
	});

	test("an event made by a script is no person", () => {
		const target = page();
		let sent = 0;
		const whenUsed = firstInput(target, () => false);
		whenUsed(() => {
			sent += 1;
		});
		target.input("keydown", false);
		expect(sent).toBe(0);
		target.input("keydown");
		expect(sent).toBe(1);
	});

	test("input from before it listened counts", () => {
		let sent = 0;
		const whenUsed = firstInput(page(), () => true);
		whenUsed(() => {
			sent += 1;
		});
		expect(sent).toBe(1);
	});
});
