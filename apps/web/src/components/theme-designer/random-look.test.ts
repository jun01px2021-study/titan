/// <reference types="bun" />
// "Surprise me" in the theme designer (#1783, #1887).
import { describe, expect, test } from "bun:test";
import { flairOfKind, isKnownPiece } from "@hype/contracts/flair-catalog";
import { THEME_COVERS, THEME_FLAIR } from "@hype/contracts/flair-themes";
import { THEME_EFFECTS } from "@hype/contracts/theme-effects";
import { THEME_FONTS } from "@hype/contracts/theme-fonts";
import { SITE_FONT } from "@hype/contracts/theme-lettering";
import {
	cleanLook,
	READY_SCENES,
	type ThemeLook,
} from "@hype/contracts/theme-look";
import { themeLookInputSchema } from "@hype/contracts/theme-look-schemas";
import { readableLook } from "@hype/contracts/theme-readable";
import { DRAWN_SCENES, THEME_PATTERNS } from "@hype/contracts/theme-scenes";
import { z } from "zod";

import { fontOf, groupOf } from "./font-model";
import { randomLook, randomScene } from "./random-look";
import { colorSets } from "./scene-colors";

const NOTHING: ReadonlySet<string> = new Set();
const EVERYTHING: ReadonlySet<string> = new Set(
	[...THEME_FLAIR, ...THEME_COVERS.flatMap((kind) => flairOfKind(kind))].map(
		({ id }) => id
	)
);

/** Random numbers that are the same in every run. */
function dice(): () => number {
	const most = 2_147_483_647;
	let at = 1887;
	return () => {
		at = (at * 16_807) % most;
		return at / most;
	};
}

/** What a member sees who presses the button `count` times. */
function presses(count: number, owned: ReadonlySet<string>): ThemeLook[] {
	const random = dice();
	const looks: ThemeLook[] = [];
	for (let i = 0; i < count; i += 1) {
		const from = { before: looks.at(-1), owned, random };
		const sets = colorSets([
			{ hue: (i * 47) % 360, strength: 1 },
			{ hue: (i * 47 + 120) % 360, strength: 1 },
		]);
		looks.push(randomLook(randomScene(from), sets, from));
	}
	return looks;
}
const LOOKS = presses(3000, EVERYTHING);

/** The part of a JSON schema that says what a look may hold. */
interface Rule {
	anyOf?: Rule[];
	const?: string;
	enum?: string[];
	items?: Rule;
	oneOf?: Rule[];
	properties?: Record<string, Rule>;
	type?: string;
}

/** The path of every value a look may hold, with its rule. */
function rulesIn(rule: Rule, path = ""): [string, Rule][] {
	const kinds = rule.anyOf ?? rule.oneOf;
	if (kinds) {
		return kinds.flatMap((one) =>
			rulesIn(one, `${path}:${one.properties?.kind?.const}`)
		);
	}
	if (rule.items) {
		return rulesIn(rule.items, `${path}[]`);
	}
	if (rule.properties) {
		return Object.entries(rule.properties).flatMap(([key, one]) =>
			rulesIn(one, `${path}.${key}`)
		);
	}
	return [[path, rule]];
}

/** Every value of a look, under the same paths. */
function valuesIn(value: unknown, path = ""): [string, unknown][] {
	if (Array.isArray(value)) {
		return value.flatMap((one) => valuesIn(one, `${path}[]`));
	}
	if (value !== null && typeof value === "object") {
		const at = "kind" in value ? `${path}:${value.kind}` : path;
		return Object.entries(value).flatMap(([key, one]) =>
			valuesIn(one, `${at}.${key}`)
		);
	}
	return [[path, value]];
}

const idsOf = (list: readonly { id: string }[]) =>
	list.map(({ id }) => id).sort();
/** Every id that came up, once. */
const cameUp = (idsIn: (look: ThemeLook) => (string | undefined)[]) =>
	[...new Set(LOOKS.flatMap(idsIn))].filter((id) => id !== undefined).sort();
const sceneIds = (wanted: "drawn" | "ready") =>
	cameUp(({ scene }) => [scene.kind === wanted ? scene.id : undefined]);

describe("every option can come up", () => {
	// The list comes from what the server takes, so an option that is new there
	// fails here until "Surprise me" knows it.
	test("every setting, but a picture of their own", () => {
		const seen = new Map<string, Set<unknown>>();
		for (const [path, value] of LOOKS.flatMap((look) => valuesIn(look))) {
			seen.set(path, (seen.get(path) ?? new Set()).add(value));
		}
		const all: unknown = z.toJSONSchema(themeLookInputSchema);
		const missing = rulesIn(all as Rule).flatMap(([path, rule]) => {
			const values = seen.get(path) ?? new Set();
			if (rule.enum) {
				return rule.enum
					.filter((choice) => !values.has(choice))
					.map((choice) => `${path}=${choice}`);
			}
			// An amount that never changes was not mixed.
			const isAmount = rule.type === "integer" || rule.type === "number";
			return values.size > (isAmount ? 1 : 0) ? [] : [path];
		});
		const isPicture = (path: string) => path.startsWith(".scene:picture.");
		expect(missing.filter((path) => !isPicture(path))).toEqual([]);
		expect(missing.some(isPicture)).toBe(true);
		expect(LOOKS.some(({ scene }) => scene.kind === "picture")).toBe(false);
	});

	test("every font, scene, theme, pattern and effect", () => {
		expect(cameUp((look) => [fontOf(look, "head").id])).toEqual(
			[...idsOf(THEME_FONTS), SITE_FONT].sort()
		);
		expect(sceneIds("drawn")).toEqual(idsOf(DRAWN_SCENES));
		expect(sceneIds("ready")).toEqual(idsOf(READY_SCENES));
		expect(
			cameUp(({ scene }) => [scene.kind === "theme" ? scene.theme : undefined])
		).toEqual(idsOf(THEME_FLAIR));
		expect(cameUp(({ finish }) => [finish?.pattern?.id])).toEqual(
			idsOf(THEME_PATTERNS)
		);
		expect(cameUp(({ effects = [] }) => effects.map(({ id }) => id))).toEqual(
			idsOf(THEME_EFFECTS)
		);
	});
});

describe("every surprise", () => {
	test("is a whole look that the server takes and everyone can read", () => {
		for (const look of LOOKS.slice(0, 500)) {
			expect(cleanLook(look, isKnownPiece)).toEqual(look);
			expect(themeLookInputSchema.safeParse(look).success).toBe(true);
			expect(readableLook(look).fixes).toEqual({ day: [], night: [] });
		}
	});

	test("has a text font that is easy to read", () => {
		const groups = new Set(
			LOOKS.map((look) => groupOf(fontOf(look, "text").id))
		);
		for (const hard of ["hand", "pixel", "spooky"] as const) {
			expect(groups.has(hard)).toBe(false);
		}
	});

	test("moves one thing at a time over the scene, two effects calmly", () => {
		for (const { effects = [], motion, pieces } of LOOKS) {
			const moving = [
				effects.length > 0,
				motion !== "none",
				pieces.effect !== undefined,
			].filter(Boolean);
			expect(moving.length).toBeLessThan(2);
			if (effects.length > 1) {
				expect(effects.every(({ amount }) => amount <= 40)).toBe(true);
			}
		}
	});

	test("is clearly another one than the last", () => {
		let sameText = 0;
		for (const [i, look] of LOOKS.entries()) {
			const last = LOOKS[i - 1];
			if (last) {
				expect(look.scene).not.toEqual(last.scene);
				expect(fontOf(look, "head").id).not.toBe(fontOf(last, "head").id);
				sameText += fontOf(look, "text").id === fontOf(last, "text").id ? 1 : 0;
			}
		}
		expect(sameText).toBe(0);
	});

	test("wears only what the member owns", () => {
		for (const { pieces, scene } of presses(300, NOTHING)) {
			expect(pieces).toEqual({});
			expect(scene.kind).not.toBe("theme");
		}
		const [frame] = flairOfKind("frame");
		const worn = presses(300, new Set([frame?.id ?? ""])).map(
			({ pieces }) => pieces
		);
		expect(worn).toContainEqual({ frame: frame?.id });
		expect(worn.every((pieces) => !(pieces.banner || pieces.effect))).toBe(
			true
		);
	});

	test("works before the colors of a scene are known", () => {
		const from = { owned: NOTHING, random: () => 0 };
		const look = randomLook(randomScene(from), [], from);
		expect(cleanLook(look, isKnownPiece)).toEqual(look);
	});
});
