/// <reference types="bun" />
// Email switches (#238): mail groups, the opt-in daily digest and one switch
// per notification category.
import { describe, expect, test } from "bun:test";

import {
	emailKindAllowed,
	emailSwitches,
	emailTargetOn,
	unsubscribeTargetFor,
} from "./prefs";

describe("email switches", () => {
	test("groups and categories start on, the digest and news start off", () => {
		const { categories, topics } = emailSwitches(null);
		expect(categories).toEqual({
			account: true,
			digest: false,
			news: false,
			recap: true,
		});
		expect(Object.values(topics).every(Boolean)).toBe(true);
		expect(emailTargetOn({ optIn: ["digest"] }, "digest")).toBe(true);
		// The digest is opt-in: an optOut entry never turns it on.
		expect(emailTargetOn({ optOut: ["digest"] }, "digest")).toBe(false);
	});

	test("instant mail needs its group and its category on", () => {
		expect(emailKindAllowed({}, "trade-offer")).toBe(true);
		expect(emailKindAllowed({ optOut: ["trading"] }, "trade-offer")).toBe(
			false
		);
		expect(emailKindAllowed({ optOut: ["account"] }, "trade-offer")).toBe(
			false
		);
		expect(emailKindAllowed({ optOut: ["trading"] }, "market-sold")).toBe(true);
		expect(emailKindAllowed({}, "daily-digest")).toBe(false);
		expect(emailKindAllowed({ optIn: ["digest"] }, "daily-digest")).toBe(true);
	});

	test("required mail always goes and has no unsubscribe link", () => {
		expect(emailKindAllowed({ optOut: ["account", "system"] }, "receipt")).toBe(
			true
		);
		expect(unsubscribeTargetFor("receipt")).toBeNull();
		expect(unsubscribeTargetFor("trade-offer")).toBe("trading");
		expect(unsubscribeTargetFor("monthly-recap")).toBe("recap");
		expect(unsubscribeTargetFor("daily-digest")).toBe("digest");
	});
});
