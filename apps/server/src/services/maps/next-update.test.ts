// The public view of the next map update (#427): a future date shows with its
// note; no date, or one that has passed, shows as none.
import { describe, expect, test } from "bun:test";

import { toNextUpdate } from "./next-update";

const NOW = new Date("2027-01-10T12:00:00.000Z");

describe("toNextUpdate", () => {
	test("no config or no date: none", () => {
		expect(toNextUpdate(null, NOW)).toEqual({ at: null, note: "" });
		expect(toNextUpdate({ nextMapUpdateAt: null }, NOW)).toEqual({
			at: null,
			note: "",
		});
	});

	test("a future date shows with its note", () => {
		const at = new Date("2027-01-12T18:00:00.000Z");
		expect(
			toNextUpdate(
				{ nextMapUpdateAt: at, nextMapUpdateNote: "5 new maps" },
				NOW
			)
		).toEqual({ at: at.toISOString(), note: "5 new maps" });
	});

	test("a date that has passed hides the countdown", () => {
		expect(
			toNextUpdate(
				{
					nextMapUpdateAt: new Date("2027-01-10T11:59:59.000Z"),
					nextMapUpdateNote: "old",
				},
				NOW
			)
		).toEqual({ at: null, note: "" });
	});
});
