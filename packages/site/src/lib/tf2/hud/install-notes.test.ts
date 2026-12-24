import { describe, expect, test } from "bun:test";

import { type HudLayoutInput, hudLayoutSchema } from "@hype/tf-hud";

import { installNotes, layoutNotes } from "./install-notes";
import { emptyLayout } from "./layout";

const layout = (input: Partial<HudLayoutInput>) =>
	hudLayoutSchema.parse({ name: "Test", schemaVersion: 1, ...input });
const crosshair = (visible: boolean) =>
	layout({ screens: { game: { elements: { crosshair: { visible } } } } });

describe("installNotes", () => {
	test("TF2's own HUD only says where the folder goes", () => {
		expect(installNotes(emptyLayout())).toEqual([
			expect.stringContaining("tf/custom"),
		]);
	});

	test("a HUD with a crosshair says how to hide TF2's", () => {
		expect(installNotes(crosshair(true))[1]).toContain("crosshair 0");
		expect(installNotes(crosshair(false))).toHaveLength(1);
	});

	test("see-through viewmodels name the settings they need", () => {
		const notes = installNotes(layout({ toggles: { transparent: true } }));
		expect(notes[1]).toContain("r_drawviewmodel 1");
	});

	test("a HUD the launcher installs only needs the console settings", () => {
		expect(layoutNotes(emptyLayout())).toEqual([]);
		expect(layoutNotes(crosshair(true))).toEqual([
			expect.stringContaining("crosshair 0"),
		]);
	});
});
