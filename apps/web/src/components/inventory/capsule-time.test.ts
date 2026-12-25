import { describe, expect, test } from "bun:test";

import { isSealedCopy, opensInText } from "./capsule-time";

const now = Date.parse("2026-01-01T00:00:00.000Z");
const opensAt = "2026-01-07T04:00:00.000Z";

describe("a Time Capsule's countdown (#935)", () => {
	test("counts down, then says it is ready", () => {
		expect(opensInText(opensAt, now)).toBe("Opens in 6d 4h");
		expect(opensInText(opensAt, Date.parse(opensAt))).toBe("Ready to open");
	});

	test("sealed until its time; every other item never is", () => {
		expect(isSealedCopy({ opensAt }, now)).toBe(true);
		expect(isSealedCopy({ opensAt }, Date.parse(opensAt))).toBe(false);
		expect(isSealedCopy({ opensAt: null }, now)).toBe(false);
		expect(isSealedCopy({}, now)).toBe(false);
	});
});
