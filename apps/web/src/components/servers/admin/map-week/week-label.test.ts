/// <reference types="bun" />
import { expect, test } from "bun:test";

import { weekLabel } from "./week-label";

test("a week reads by its first and last day, also over a new year", () => {
	expect(weekLabel("2026-12-21")).toBe("21 Dec to 27 Dec");
	expect(weekLabel("2026-12-28")).toBe("28 Dec to 3 Jan");
});
