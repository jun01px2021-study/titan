/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import { ADMIN_XP_SOURCES, type AdminXpSource } from "./admin-xp";
import { STAFF_ACTIVITY_TYPES } from "./staff-activity";
import { STAFF_PASSIVE_SOURCES } from "./staff-profile";

describe("kinds of staff action", () => {
	test("every action source is counted once, time on servers never", () => {
		const passive = new Set<AdminXpSource>(STAFF_PASSIVE_SOURCES);
		const counted = STAFF_ACTIVITY_TYPES.flatMap((t): AdminXpSource[] => [
			...t.sources,
		]);
		expect(counted.toSorted()).toEqual(
			ADMIN_XP_SOURCES.filter((s) => !passive.has(s)).toSorted()
		);
	});
});
