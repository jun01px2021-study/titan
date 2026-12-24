/// <reference types="bun" />

// A setting picked in the ⌘K command menu is revealed by the settings search:
// at once when a settings page is open, else when one opens.

import { describe, expect, test } from "bun:test";

import {
	onRevealSetting,
	REVEAL_PENDING_MS,
	type RevealTarget,
	revealSetting,
	takeRevealSetting,
} from "./settings-reveal";

const SFX: RevealTarget = { anchor: "setting-siteSounds", card: "theme" };

describe("settings reveal", () => {
	test("an open settings page gets it at once, and it is not kept", () => {
		const got: RevealTarget[] = [];
		const stop = onRevealSetting((target) => got.push(target));
		revealSetting(SFX);
		stop();
		expect(got).toEqual([SFX]);
		expect(takeRevealSetting()).toBeNull();
	});

	test("waits for a settings page to open, once", () => {
		revealSetting(SFX, 1000);
		expect(takeRevealSetting(1500)).toEqual(SFX);
		expect(takeRevealSetting(1600)).toBeNull();
	});

	test("a request nobody took is dropped", () => {
		revealSetting(SFX, 0);
		expect(takeRevealSetting(REVEAL_PENDING_MS)).toBeNull();
	});
});
