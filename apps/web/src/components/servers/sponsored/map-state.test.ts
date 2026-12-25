import { describe, expect, test } from "bun:test";
import {
	SPONSORED_MAP_ROLLOUTS,
	SPONSORED_MAP_SHOWN_STATES,
	type SponsoredMap,
} from "@hype/contracts/sponsored-map-uploads";

import { sponsoredMapState } from "./map-state";

const map = (over: Partial<SponsoredMap> = {}): SponsoredMap => ({
	createdAt: "2026-12-01T10:00:00.000Z",
	decidedAt: null,
	files: [{ kind: "bsp", name: "koth_new.bsp", size: 1000 }],
	id: "64b000000000000000000001",
	map: "koth_new",
	reason: "",
	rollout: null,
	state: "waiting",
	submittedAt: null,
	upload: null,
	uploadedBy: "Mapper",
	...over,
});

describe("sponsoredMapState", () => {
	test("every state and every step of an approved map has a name", () => {
		for (const state of SPONSORED_MAP_SHOWN_STATES) {
			expect(sponsoredMapState(map({ state })).label).not.toBe("");
		}
		for (const rollout of SPONSORED_MAP_ROLLOUTS) {
			const shown = sponsoredMapState(map({ rollout, state: "approved" }));
			expect(shown.text).not.toBe("");
		}
	});

	test("a refused map says why", () => {
		expect(
			sponsoredMapState(map({ reason: "Players get stuck", state: "refused" }))
		).toEqual({ label: "Refused", text: "Players get stuck", tone: "bad" });
	});

	test("an upload that stopped names the files to choose again", () => {
		const upload = { mine: true, parts: [{ file: "koth_new.bsp", got: [] }] };
		expect(
			sponsoredMapState(map({ state: "uploading", upload })).text
		).toContain("koth_new.bsp");
	});

	test("with every part there only the last step is left", () => {
		const upload = { mine: true, parts: [{ file: "koth_new.bsp", got: [0] }] };
		expect(
			sponsoredMapState(map({ state: "uploading", upload })).text
		).toContain("All files are here");
	});

	test("the upload of somebody else names them", () => {
		const upload = { mine: false, parts: [] };
		expect(
			sponsoredMapState(map({ state: "uploading", upload })).text
		).toContain("Mapper");
	});

	test("what this page sends is not called stopped", () => {
		const upload = { mine: true, parts: [] };
		expect(
			sponsoredMapState(map({ state: "uploading", upload }), true).label
		).toBe("Uploading");
	});
});
