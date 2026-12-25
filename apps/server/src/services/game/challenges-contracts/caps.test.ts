import { describe, expect, it } from "bun:test";
import { LAW_PROGRESS_CAPS, progressCap } from "@hype/game-contract";

import type { EventCtx } from "../core/registry";
import { clampDelta, GOAL_MINUTES, goalCap } from "./caps";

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

describe("clampDelta", () => {
	const at = new Date("2026-12-25T10:00:00Z");
	const code = "arcade_sleigh_score";
	const clamp = (window: { verified?: boolean }) => {
		const audits: unknown[] = [];
		const ctx = {
			audit: (a: unknown) => audits.push(a),
		} as unknown as EventCtx;
		const moment = { from: at, to: at, ...window };
		const delta = clampDelta(ctx, "challenge:a", 14_555, code, moment);
		return { audits: audits.length, delta };
	};

	it("cuts what a game server sends in one moment to the burst", () => {
		expect(clamp({})).toEqual({ audits: 1, delta: progressCap(code).burst });
	});

	it("leaves a play the website checked itself whole (#2046)", () => {
		expect(clamp({ verified: true })).toEqual({ audits: 0, delta: 14_555 });
	});
});
