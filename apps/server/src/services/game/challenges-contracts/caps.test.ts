import { describe, expect, it } from "bun:test";
import { LAW_PROGRESS_CAPS, progressCap } from "@hype/game-contract";

import { GOAL_MINUTES, goalCap } from "./caps";

const official = { trust: "official" as const };

// titantf/titan#1128: King of Orange asks 5,000,000 damage on x1000, where the
// flat 50,000/min magnitude cap clamped nearly every point.
describe("goalCap", () => {
	it("grows a magnitude cap to the goal on official servers", () => {
		const cap = goalCap(official, "damage", 5_000_000);
		expect(cap.perMinute).toBe(5_000_000 / GOAL_MINUTES);
		expect(cap.burst).toBe(cap.perMinute);
	});

	it("never goes below the flat magnitude cap", () => {
		expect(goalCap(official, "damage", 1000)).toEqual(progressCap("damage"));
		expect(goalCap(official, "damage", 1000).perMinute).toBe(
			LAW_PROGRESS_CAPS.magnitude
		);
	});

	it("keeps the flat cap on community and dev servers", () => {
		for (const trust of ["community", "dev"] as const) {
			expect(goalCap({ trust }, "damage", 5_000_000)).toEqual(
				progressCap("damage")
			);
		}
	});

	it("keeps count modules and own rate caps", () => {
		for (const module of ["kill", "play_time", "distance", "distance_air"]) {
			expect(goalCap(official, module, 5_000_000)).toEqual(progressCap(module));
		}
	});
});
