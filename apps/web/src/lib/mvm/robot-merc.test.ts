import { describe, expect, test } from "bun:test";
import type { ClassCatalog } from "@hype/tf-stage";

import { withLook } from "./cosmetics";
import { type Bot, newBot } from "./mission";
import { robotMerc, robotNotes } from "./robot-merc";
import { previewOf } from "./robot-preview";

const CATALOG: ClassCatalog = {
	class: "heavy",
	items: {
		5: { m: "w/fists", n: "Fists", s: "melee" },
		6: { m: "w/minigun", n: "Minigun", s: "primary" },
		331: { m: "w/steel", n: "Fists of Steel", s: "melee" },
		378: { m: "h/captain", n: "The Team Captain", p: 1, s: "cosmetic" },
		900: { n: "New Hat", nm: 1, s: "cosmetic" },
	},
	stock: { melee: 5, primary: 6 },
	v: 1,
};
const robot = (patch: Partial<Bot>) =>
	previewOf({ ...newBot(), botClass: "Heavyweapons", ...patch });
const merc = (patch: Partial<Bot>) => robotMerc(CATALOG, "heavy", robot(patch));

describe("a robot on the 3D stage", () => {
	test("a giant is BLU, at its size, with the giant model", () => {
		expect(merc({ attributes: ["MiniBoss"], scale: "1.9" })).toMatchObject({
			cls: "heavy",
			items: [{ held: true, model: "w/minigun" }],
			robot: { giant: true, scale: 1.9 },
			team: "blu",
		});
	});

	test("it wears its cosmetics with their looks", () => {
		const items = ["Team Captain", "Fists of Steel"];
		const spec = merc({
			itemAttributes: withLook([], "Team Captain", {
				effect: 13,
				paint: 0xe6_e6_e6,
			}),
			items,
			weaponRestrictions: "MeleeOnly",
		});
		expect(spec.unusual).toBe(13);
		expect(spec.items).toMatchObject([
			{ held: true, model: "w/steel" },
			{ model: "h/captain", paint: 0xe6_e6_e6 },
		]);
	});

	test("a robot with the player's model is no robot", () => {
		const spec = merc({ extra: [{ key: "UseHumanModel", value: "1" }] });
		expect(spec.robot).toBeUndefined();
		expect(spec.team).toBe("blu");
	});
});

describe("what the picture leaves out", () => {
	test("nothing for a plain robot", () => {
		expect(robotNotes(CATALOG, robot({ items: ["Team Captain"] }))).toEqual([]);
	});

	test("a custom model, and items that do not fit", () => {
		const notes = robotNotes(
			CATALOG,
			robot({
				extra: [{ key: "UseCustomModel", value: "models/a.mdl" }],
				items: ["New Hat", "Bonk Helm", "TF_WEAPON_PISTOL"],
			})
		);
		expect(notes).toHaveLength(3);
		expect(notes[0]).toContain("custom model");
		expect(notes[1]).toContain("Bonk Helm");
		expect(notes[1]).not.toContain("TF_WEAPON_PISTOL");
		expect(notes[2]).toContain("New Hat");
	});

	test("a hat over the one built into the robot", () => {
		const catalog: ClassCatalog = {
			...CATALOG,
			items: { 901: { m: "h/helm", n: "Helm", r: ["hat"], s: "cosmetic" } },
		};
		const notes = (botClass: Bot["botClass"]) =>
			robotNotes(catalog, robot({ botClass, items: ["Helm"] }));
		expect(notes("Heavyweapons")).toEqual([]);
		expect(notes("Soldier")).toHaveLength(1);
	});

	test("the Sentry Buster has no model", () => {
		const buster = previewOf({ ...newBot(), template: "T_TFBot_SentryBuster" });
		expect(robotNotes(null, buster)).toHaveLength(1);
	});
});
