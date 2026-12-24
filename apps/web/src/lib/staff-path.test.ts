/// <reference types="bun" />

import { describe, expect, test } from "bun:test";

import { isStaffPath } from "@/lib/staff-path";

describe("isStaffPath", () => {
	test("is the staff console and every page in it", () => {
		for (const path of ["/admin", "/admin/", "/admin/items?q=hat"]) {
			expect(isStaffPath(path)).toBe(true);
		}
	});

	test("is no page outside it", () => {
		for (const path of ["/", "/administrators", "/id/admin", "", null]) {
			expect(isStaffPath(path)).toBe(false);
		}
	});
});
