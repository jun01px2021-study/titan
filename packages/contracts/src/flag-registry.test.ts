import { describe, expect, test } from "bun:test";

import {
	defaultFeatureFlags,
	FEATURE_FLAG_KEYS,
	FEATURE_FLAGS,
	isFeatureFlagKey,
	overlayFeatureFlags,
} from "./flag-registry";

describe("feature flag registry", () => {
	test("the registered flags and their defaults", () => {
		expect(FEATURE_FLAG_KEYS).toEqual([
			"crossServerChat",
			"botWithdrawals",
			"wearLoadouts",
			"auctions",
			"roulette",
			"blackjack",
		]);
		expect(FEATURE_FLAGS.botWithdrawals.default).toBe(true);
		expect(defaultFeatureFlags()).toEqual({
			auctions: false,
			blackjack: false,
			botWithdrawals: true,
			crossServerChat: true,
			roulette: false,
			wearLoadouts: true,
		});
	});

	test("an API answer overlays the defaults; anything else is ignored", () => {
		expect(overlayFeatureFlags(null)).toEqual(defaultFeatureFlags());
		expect(overlayFeatureFlags("nope")).toEqual(defaultFeatureFlags());
		expect(overlayFeatureFlags({ botWithdrawals: false, nope: true })).toEqual({
			...defaultFeatureFlags(),
			botWithdrawals: false,
		});
		expect(overlayFeatureFlags({ botWithdrawals: "no" })).toEqual(
			defaultFeatureFlags()
		);
	});

	test("every flag has a description", () => {
		for (const key of FEATURE_FLAG_KEYS) {
			expect(FEATURE_FLAGS[key].description.length).toBeGreaterThan(10);
		}
	});

	test("unknown keys and prototype names are not flags", () => {
		expect(isFeatureFlagKey("botWithdrawals")).toBe(true);
		expect(isFeatureFlagKey("arcade")).toBe(false);
		expect(isFeatureFlagKey("toString")).toBe(false);
		expect(isFeatureFlagKey("__proto__")).toBe(false);
		expect(isFeatureFlagKey(1)).toBe(false);
	});
});
