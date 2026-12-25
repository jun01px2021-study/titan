/// <reference types="bun" />

import { describe, expect, test } from "bun:test";
import { QUALITIES, QUALITY_COLOR } from "@hype/contracts/tf2-trading";

import { QUALITY_OPTIONS } from "./qualities";

describe("QUALITY_OPTIONS", () => {
	test("any quality comes first, with an empty ring", () => {
		expect(QUALITY_OPTIONS[0]).toEqual({
			label: "Any quality",
			mark: { color: null },
			value: "",
		});
	});

	test("every quality has a dot in its own colour (#2008)", () => {
		expect(
			QUALITY_OPTIONS.slice(1).map(({ mark, value }) => [value, mark.color])
		).toEqual(QUALITIES.map((id) => [id, QUALITY_COLOR[id]]));
	});
});
