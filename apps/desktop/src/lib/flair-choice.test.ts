// Others' flair on the account (#668): whose choice counts, and what the
// launcher keeps of it.
import { describe, expect, test } from "bun:test";

import { flairOf, meetFlair } from "./flair-choice";

describe("the account's answer", () => {
	test("a default is no choice", () => {
		expect(flairOf({ saved: [], values: { othersFlair: true } })).toBeNull();
	});

	test("on and off are, once the player chose", () => {
		expect(
			flairOf({ saved: ["othersFlair"], values: { othersFlair: true } })
		).toBe(true);
		expect(
			flairOf({ saved: ["othersFlair"], values: { othersFlair: false } })
		).toBe(false);
	});
});

describe("the account and this launcher", () => {
	test("a choice made only here goes to an account without one", () => {
		expect(meetFlair(null, true)).toBe("save");
	});

	test("the account's own choice always counts", () => {
		expect(meetFlair(true, true)).toBe("follow");
		expect(meetFlair(false, true)).toBe("follow");
		expect(meetFlair(false, false)).toBe("follow");
	});

	test("nothing chosen anywhere saves nothing", () => {
		expect(meetFlair(null, false)).toBe("follow");
	});
});
