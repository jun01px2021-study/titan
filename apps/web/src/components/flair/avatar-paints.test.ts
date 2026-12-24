import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import {
	AVATAR_CLASSES,
	AVATAR_PAINTS,
	classPortraitPath,
} from "@hype/contracts/avatar-choice";

import { CLASS_PAINTS, TF_CLASSES } from "@/lib/class-avatar";
import { AVATAR_PICKER_HREF } from "./look-slots";

type Tones = Record<"base" | "edge" | "glow" | "ink" | "lit", string>;
const tonesOf = ({ base, edge, glow, ink, lit }: Tones): Tones => ({
	base,
	edge,
	glow,
	ink,
	lit,
});

// The server draws class portraits (#434) from the contract's paints and the
// silhouettes in public/avatars/class; the placeholder avatars draw the same
// art from @hype/ui. A portrait and a placeholder must look alike.
describe("class portrait avatars", () => {
	test("use the placeholder avatars' classes and paints", () => {
		expect([...AVATAR_CLASSES]).toEqual([...TF_CLASSES]);
		expect(AVATAR_PAINTS.map(tonesOf)).toEqual(CLASS_PAINTS.map(tonesOf));
	});

	test("have a silhouette for every class", () => {
		for (const tfClass of AVATAR_CLASSES) {
			expect(
				existsSync(
					join(import.meta.dir, `../../../public/avatars/class/${tfClass}.svg`)
				)
			).toBe(true);
		}
	});

	test("are served by the API, and the picker opens from one address", () => {
		expect(classPortraitPath("spy", "australium-gold")).toBe(
			"/api/core/avatar/class/spy/australium-gold.png"
		);
		expect(AVATAR_PICKER_HREF).toBe("/loadout/website?avatar=choose");
	});
});
