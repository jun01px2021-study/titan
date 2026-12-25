/// <reference types="bun" />
// A Backbling as the 3D stage hangs it on a class's back (#332, #2021).
import { describe, expect, test } from "bun:test";
import { BACKBLINGS } from "@hype/contracts/backblings";
import { WEAPON_CLASSES } from "@hype/contracts/weapon-loadout";

import { backblingWorn } from "./backbling-worn";

describe("backblingWorn", () => {
	test("puts the item where the game does, on the class's own back", () => {
		expect(backblingWorn("lantern", "scout")).toEqual({
			angles: [-90, 90],
			position: [0, 19.3, 4.1],
			scale: 0.65,
			url: "/assets/tf2/backblings/models__props_2fort__lantern001_off.glb",
		});
		expect(backblingWorn("lantern", "spy")?.position[2]).toBeCloseTo(-1.9);
	});

	test("every Backbling on every class", () => {
		for (const { slug } of BACKBLINGS) {
			for (const { id } of WEAPON_CLASSES) {
				expect(backblingWorn(slug, id)?.url).toEndWith(".glb");
			}
		}
	});

	test("an empty slot or an unknown item has nothing on the back", () => {
		for (const slug of [undefined, null, "", "no_such_thing"]) {
			expect(backblingWorn(slug, "scout")).toBeUndefined();
		}
	});

	test("takes a solid paint and every colour of a moving one", () => {
		expect(backblingWorn("bucket", "scout", "#FF8000")?.paint).toEqual({
			colors: [0xff_80_00],
			seconds: 0,
		});
		expect(
			backblingWorn("bucket", "scout", "sweep 6 FF0000 00FF00 0000FF")?.paint
		).toEqual({ colors: [0xff_00_00, 0x00_ff_00, 0x00_00_ff], seconds: 6 });
		expect(backblingWorn("bucket", "scout", "no paint")).not.toHaveProperty(
			"paint"
		);
	});
});
