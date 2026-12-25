// The staff features an owner can hand out (#498): what may be on the list,
// and that nothing outside it gets through the schemas.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

import {
	accessRole,
	isStaffAccessKey,
	isStaffAccessRole,
	STAFF_ACCESS,
	STAFF_ACCESS_KEYS,
	STAFF_ACCESS_ROLES,
} from "./staff-access";
import {
	savedStaffAccessSchema,
	setStaffAccessSchema,
	staffAccessParamSchema,
} from "./staff-access-schemas";
import { STAFF_ACCESS_TEXT } from "./staff-access-text";

const SENSITIVE =
	/access$|role|staff|payment|payout|money|price|gem|credit|refund|withdraw|secret|token|flag|email/i;
const IMPORTS_ZOD = /from "zod"/;

describe("the staff features an owner can hand out", () => {
	test("each has a staff role by default, never player", () => {
		for (const key of STAFF_ACCESS_KEYS) {
			expect(isStaffAccessRole(STAFF_ACCESS[key].role)).toBe(true);
		}
		expect(STAFF_ACCESS_ROLES as readonly string[]).not.toContain("user");
	});

	test("none is about access, staff, money or keys", () => {
		expect(STAFF_ACCESS_KEYS.filter((key) => SENSITIVE.test(key))).toEqual([]);
	});

	test("have names and pages of their own", () => {
		const all = Object.values(STAFF_ACCESS);
		const pages = all.flatMap(({ page }) => (page ? [page] : []));
		const labels = Object.values(STAFF_ACCESS_TEXT).map(({ label }) => label);
		expect(new Set(labels).size).toBe(all.length);
		expect(new Set<string>(pages).size).toBe(pages.length);
	});

	test("without a saved role the built-in one applies", () => {
		for (const key of STAFF_ACCESS_KEYS) {
			expect(accessRole(key, null)).toBe(STAFF_ACCESS[key].role);
			expect(accessRole(key, {})).toBe(STAFF_ACCESS[key].role);
		}
		expect(accessRole("gallery", { gallery: "root" })).toBe("root");
		expect(accessRole("updates", { gallery: "root" })).toBe("mod");
	});

	test("the client entry point has no zod", () => {
		const source = readFileSync(
			new URL("./staff-access.ts", import.meta.url),
			"utf8"
		);
		expect(IMPORTS_ZOD.test(source)).toBe(false);
	});
});

describe("what a save accepts", () => {
	const reason = "less work for admins";

	test("a feature on the list, a staff role and a reason", () => {
		expect(staffAccessParamSchema.parse({ key: "gallery" }).key).toBe(
			"gallery"
		);
		expect(setStaffAccessSchema.parse({ reason, role: "admin" }).role).toBe(
			"admin"
		);
	});

	test("nothing else", () => {
		for (const key of ["access", "staff", "payments", "toString", ""]) {
			expect(isStaffAccessKey(key)).toBe(false);
			expect(staffAccessParamSchema.safeParse({ key }).success).toBe(false);
		}
		for (const role of ["user", "owner", "", null]) {
			expect(isStaffAccessRole(role)).toBe(false);
			expect(setStaffAccessSchema.safeParse({ reason, role }).success).toBe(
				false
			);
		}
		expect(setStaffAccessSchema.safeParse({ role: "admin" }).success).toBe(
			false
		);
		expect(savedStaffAccessSchema.safeParse({ gallery: "user" }).success).toBe(
			false
		);
	});
});
