/// <reference types="bun" />
import { expect, test } from "bun:test";

import { adminPathOf } from "./admin-path";

test("keeps a page of the staff console, with its query", () => {
	expect(adminPathOf("/admin")).toBe("/admin");
	expect(adminPathOf("/admin/people?role=mod")).toBe("/admin/people?role=mod");
	expect(adminPathOf("/admin?x=1")).toBe("/admin?x=1");
});

test("everything else goes to the console's home", () => {
	for (const other of [
		undefined,
		null,
		["/admin/people"],
		"",
		"/",
		"/administrator",
		"//evil.example/admin/",
		"https://evil.example/admin/",
	]) {
		expect(adminPathOf(other)).toBe("/admin");
	}
});
