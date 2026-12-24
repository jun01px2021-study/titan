import { describe, expect, test } from "bun:test";
import type { WornClass, WornClassLook } from "@hype/contracts/worn-look";
import type { ClassCatalog } from "@hype/tf-stage";

import { TF_CLASSES } from "@/lib/class-avatar";

import { poseFigure, poseSpec } from "./pose-spec";

const HAT = 1;
const CATALOG: ClassCatalog = {
	class: "medic",
	items: { [HAT]: { m: "hats/cap", n: "Cap", s: "cosmetic" } },
	stock: {},
	v: 1,
};
const look = (cls: WornClass): WornClassLook => ({
	class: cls,
	items: [
		{
			def: HAT,
			effect: 13,
			model: null,
			paint: null,
			quality: null,
			style: null,
		},
	],
	seenAt: "2026-12-17T00:00:00.000Z",
	team: "blu",
});
const LOOKS = [look("medic"), look("heavy")];

describe("who shows a pose", () => {
	test("the class last worn in game that can do it, in its look", () => {
		expect(poseFigure(TF_CLASSES, "", LOOKS)).toEqual({
			cls: "medic",
			look: look("medic"),
		});
		expect(poseFigure(["scout", "heavy"], undefined, LOOKS).cls).toBe("heavy");
	});

	test("the class that was asked for, in its look when it has one", () => {
		expect(poseFigure(TF_CLASSES, "heavy", LOOKS).look?.class).toBe("heavy");
		expect(poseFigure(TF_CLASSES, "spy", LOOKS)).toEqual({
			cls: "spy",
			look: null,
		});
	});

	test("without a look the Soldier, or the first who can", () => {
		expect(poseFigure(TF_CLASSES, "", []).cls).toBe("soldier");
		expect(poseFigure(["pyro", "spy"], "scout", []).cls).toBe("pyro");
	});
});

describe("the figure in a tile", () => {
	const item = { id: "taunt-kazotsky", kind: "taunt" } as const;

	test("wears the look, without its effect", () => {
		const spec = poseSpec(item, poseFigure(TF_CLASSES, "", LOOKS), CATALOG);
		expect(spec).toMatchObject({ cls: "medic", team: "blu" });
		expect(spec?.items).toHaveLength(1);
		expect(spec?.act).toBeDefined();
		expect(spec?.unusual).toBeUndefined();
	});

	test("stands as the class comes when its items did not load", () => {
		const spec = poseSpec(item, poseFigure(TF_CLASSES, "", LOOKS), null);
		expect(spec).toMatchObject({ cls: "medic", team: "blu" });
		expect(spec?.items ?? []).toEqual([]);
	});
});
