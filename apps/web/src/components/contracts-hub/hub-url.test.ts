import { describe, expect, test } from "bun:test";

import { DEFAULT_VIEW, viewFromQuery, viewHref, viewOf } from "./hub-url";

describe("hub view in the URL", () => {
	test("reads the params, unknown values fall back", () => {
		expect(viewFromQuery({ kind: "side", status: "ready" })).toEqual(
			viewOf({ kind: ["side"], status: ["ready"] })
		);
		expect(viewFromQuery({ kind: "boss", sort: ["az", "reward"] })).toEqual(
			viewOf({ sort: "az" })
		);
		expect(viewFromQuery({})).toEqual(DEFAULT_VIEW);
		// Links from before the status filter.
		expect(viewFromQuery({ kind: "all", show: "done" })).toEqual(
			viewOf({ status: ["claimed", "ended"] })
		);
	});

	test("writes the shortest URL on the view's tab", () => {
		expect(viewHref(DEFAULT_VIEW)).toBe("/contracts/market");
		// Daily shows one kind: picking it is no filter.
		expect(viewHref(viewOf({ kind: ["quest"] }), "daily")).toBe(
			"/contracts/daily"
		);
		expect(viewHref(viewOf({ sort: "ending", status: [] }), "daily")).toBe(
			"/contracts/daily?status=any&sort=ending"
		);
		expect(viewHref(viewOf({ kind: ["side"] }), "side")).toBe(
			"/contracts/side"
		);
		// A board tab shows every state: its status is no filter (#1667).
		expect(viewHref(viewOf({ sort: "az", status: [] }), "side")).toBe(
			"/contracts/side?sort=az"
		);
	});
});
