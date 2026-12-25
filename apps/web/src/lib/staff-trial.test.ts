/// <reference types="bun" />
// The casino tables (#848) while their switch is off: only admins get the
// pages, with a line that says so. The menu, the Arcade and the sitemap read
// the flags alone, so they show nothing to staff either.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";

import { StaffTrialNote } from "@/components/casino/staff-trial-note";

import { featureAccess } from "./staff-trial";

const ARCADE = join(import.meta.dir, "../app/(site)/arcade");

describe("a game whose switch is off", () => {
	test("is hidden from everybody but admins", () => {
		for (const role of [undefined, null, "", "user", "mod", "administrator"]) {
			expect(featureAccess(false, role)).toBe("hidden");
		}
		expect(featureAccess(false, "admin")).toBe("trial");
		expect(featureAccess(false, "root")).toBe("trial");
	});

	test("is open to everybody once it is on, and no trial for staff", () => {
		for (const role of [undefined, "user", "admin"]) {
			expect(featureAccess(true, role)).toBe("open");
		}
	});

	test("the three tables ask for it in their layout and show the note", () => {
		for (const game of ["roulette", "blackjack", "poker"]) {
			const layout = readFileSync(join(ARCADE, game, "layout.tsx"), "utf8");
			expect(layout).toContain(`await openOrStaffTrial("${game}")`);
			expect(layout).toContain("{trial ? <StaffTrialNote /> : null}");
		}
	});

	test("the note says that players do not see the game", () => {
		// The apostrophe is escaped in the markup.
		expect(renderToStaticMarkup(StaffTrialNote())).toContain(
			"see this game yet"
		);
	});
});
