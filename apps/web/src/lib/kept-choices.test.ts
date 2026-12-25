/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import { KEPT_MS, keptIn, keptText } from "./kept-choices";

const NOW = 1_800_000_000_000;
const text = keptText({ choices: { amount: 3 }, place: "item:key" }, NOW);

describe("kept choices", () => {
	test("come back for the same place", () => {
		expect(keptIn(text, "item:key", NOW + 1000)).toEqual({ amount: 3 });
	});

	test("not for another place, and not hours later", () => {
		expect(keptIn(text, "item:hat", NOW)).toBeNull();
		expect(keptIn(text, "item:key", NOW + KEPT_MS)).toBeNull();
	});

	test("nothing kept, or something else in the storage, gives nothing", () => {
		for (const bad of [null, "", "{", "null", "[]", '{"place":"item:key"}']) {
			expect(keptIn(bad, "item:key", NOW)).toBeNull();
		}
	});
});
