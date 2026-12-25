import { describe, expect, test } from "bun:test";

import { GALLERY_STORED_SETS } from "./gallery";
import { pictureOfReport, pictureReportId } from "./gallery-picture-report";

const key = "0a1b2c3d4e5f";

describe("the id of a reported picture", () => {
	test("every set the site stores pictures in goes there and back", () => {
		for (const set of GALLERY_STORED_SETS) {
			expect(pictureOfReport(pictureReportId({ key, set }))).toEqual({
				key,
				set,
			});
		}
	});

	test("anything else is no picture", () => {
		for (const id of [
			"",
			key,
			`other-${key}`,
			`weare-${key}0`,
			"weare-XYZ",
			`weare-${key}\n`,
		]) {
			expect(pictureOfReport(id)).toBeNull();
		}
	});
});
