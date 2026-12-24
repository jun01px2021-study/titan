// Names of the lost trail presets (titantf/titan#374): how a typed name is
// stored, and which names are the same preset.
import { describe, expect, test } from "bun:test";

import {
	cleanLostPresetName,
	LOST_PRESET_NAME_MAX,
	sameLostPreset,
} from "./domains/presentation-gamemodes/lost-presets";
import { PlusSetPayload } from "./domains/presentation-gamemodes/plus";

const save = (name: unknown) =>
	PlusSetPayload.safeParse({ action: "save", field: "lostPreset", name });

describe("lost trail preset names (#374)", () => {
	test("one line, single spaces, no control or invisible characters", () => {
		expect(cleanLostPresetName("  Red \t\n  setup ")).toBe("Red setup");
		expect(cleanLostPresetName("\u0007FF0000Red\u0001")).toBe("FF0000Red");
		expect(cleanLostPresetName("a \u0007 b")).toBe("a b");
		expect(cleanLostPresetName("Re\u200Bd\u202E")).toBe("Red");
		expect(cleanLostPresetName("\u200B \u0003")).toBe("");
	});

	test("a long name is cut between characters, never inside one", () => {
		const cut = cleanLostPresetName("🔥".repeat(LOST_PRESET_NAME_MAX + 5));
		expect(cut).toBe("🔥".repeat(LOST_PRESET_NAME_MAX));
		// The cut leaves no space at the end.
		const word = "x".repeat(LOST_PRESET_NAME_MAX - 1);
		expect(cleanLostPresetName(`${word} tail`)).toBe(word);
	});

	test("A–Z has no case in a comparison, as in the plugin", () => {
		expect(sameLostPreset("Red Setup", "red setup")).toBe(true);
		expect(sameLostPreset("Red", "Red 2")).toBe(false);
		expect(sameLostPreset("É", "é")).toBe(false);
	});

	test("the event cleans the name and refuses an empty or huge one", () => {
		expect(save(" My  setup ").data).toMatchObject({ name: "My setup" });
		expect(save("").success).toBe(false);
		expect(save(" \u0007 ").success).toBe(false);
		expect(save("x".repeat(LOST_PRESET_NAME_MAX * 4 + 1)).success).toBe(false);
		expect(save(5).success).toBe(false);
	});
});
