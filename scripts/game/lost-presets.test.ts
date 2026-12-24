// The head point (#253) and the presets (#374) of the lost trails: the plugin,
// the contract and the try-on page have the same points and limits, and a
// preset asks for Titan+ before it is worn. `bun run game:test`.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { LOST_POINTS } from "../../apps/web/src/components/commerce/plus-lost";
import {
	LOST_PRESET_ACTIONS,
	LOST_PRESET_NAME_MAX,
	LOST_PRESETS_MAX,
} from "../../packages/game-contract/src/domains/presentation-gamemodes/lost-presets";
import {
	LOST_TRAIL_PARTICLE_POINTS,
	LOST_TRAIL_POINTS,
} from "../../packages/game-contract/src/domains/presentation-gamemodes/lost-trail-options";

const ROOT = join(import.meta.dir, "..", "..");
const read = (rel: string) =>
	readFileSync(join(ROOT, rel), "utf8").replaceAll("\r\n", "\n");

const PLUGIN = "game/tf/addons/sourcemod/scripting/titan-plus";
const GLOBALS = read(`${PLUGIN}/globals.sp`);
const LOST = read(`${PLUGIN}/lost.sp`);
const PRESETS = read(`${PLUGIN}/lost_presets.sp`);
const PURE = read(`${PLUGIN}/lost_presets_pure.sp`);

const QUOTED_RE = /"([^"]*)"/gu;

/** The number of a `#define`. */
const define = (source: string, name: string): number =>
	Number(new RegExp(`#define ${name}\\s+(\\d+)`, "u").exec(source)?.[1]);
/** The strings of an array, from its name to the closing brace. */
const strings = (source: string, name: string): string[] => {
	const start = source.indexOf(`${name}[`);
	if (start === -1) {
		throw new Error(`${name} not found`);
	}
	const list = source.slice(start, source.indexOf("}", start));
	return [...list.matchAll(QUOTED_RE)].map((match) => match[1] ?? "");
};
/** The body of a SourcePawn function, from its signature to the closing brace. */
const body = (source: string, signature: string): string => {
	const start = source.indexOf(`\n${signature}\n{`);
	if (start === -1) {
		throw new Error(`${signature} not found`);
	}
	return source.slice(start, source.indexOf("\n}", start));
};

describe("the lost trail points (#253)", () => {
	test("the plugin has the points of the contract, in its order", () => {
		expect(strings(GLOBALS, "g_sLostKeys")).toEqual([...LOST_TRAIL_POINTS]);
		expect(define(GLOBALS, "LOST_POINTS")).toBe(LOST_TRAIL_POINTS.length);
		expect(strings(GLOBALS, "g_sLostLabels")).toHaveLength(
			LOST_TRAIL_POINTS.length
		);
		expect(define(read(`${PLUGIN}/lost_pure.sp`), "LOST_PARTICLE_POINTS")).toBe(
			LOST_TRAIL_PARTICLE_POINTS.length
		);
	});

	test("the head effect is on the head attachment", () => {
		const attachments = strings(LOST, "g_sLostAttachments");
		expect(attachments).toHaveLength(LOST_TRAIL_PARTICLE_POINTS.length);
		expect(attachments[LOST_TRAIL_PARTICLE_POINTS.indexOf("head")]).toBe(
			"head"
		);
	});

	test("the try-on page has the plugin's attachments", () => {
		// The special point comes last and has no attachment in the plugin.
		expect(LOST_POINTS).toHaveLength(LOST_TRAIL_POINTS.length);
		expect(
			LOST_POINTS.slice(0, -1).map((point) => point.attachment as string)
		).toEqual(strings(LOST, "g_sLostAttachments"));
	});

	test("Apply To All is not one of the points", () => {
		expect(LOST).toContain("#define LOST_ALL LOST_POINTS\n");
	});
});

describe("lost trail presets (#374)", () => {
	test("the plugin has the limits of the contract", () => {
		expect(define(PURE, "LOST_PRESETS_MAX")).toBe(LOST_PRESETS_MAX);
		expect(define(PURE, "LOST_PRESET_NAME_MAX")).toBe(LOST_PRESET_NAME_MAX);
	});

	test("the plugin sends every action of the contract", () => {
		for (const action of LOST_PRESET_ACTIONS) {
			expect(PRESETS).toContain(`Lost_EmitPreset(client, "${action}", name)`);
		}
	});

	test("loading asks for Titan+ before anything is worn", () => {
		const load = body(PRESETS, "void Lost_LoadPreset(int client, int index)");
		const steps = [
			"Lost_PresetLocked(client, trails, open)",
			"Lost_Refuse(client, locked, trails[locked], effect)",
			'if (!open || !Lost_EmitPreset(client, "load", name))',
			"if (!Lost_MayWear(client, i, trails[i]))",
			"strcopy(g_sLost[client][i]",
			"Lost_Spawn(client)",
		].map((step) => load.indexOf(step));
		expect(steps).not.toContain(-1);
		expect(steps).toEqual([...steps].sort((a, b) => a - b));
		expect(PRESETS).toContain("if (!Lost_MayWear(client, i, trails[i]))");
	});

	test("the menu is free and opens from !lt", () => {
		expect(PRESETS).not.toContain("Plus_Require");
		expect(read(`${PLUGIN}/lost_menu.sp`)).toContain(
			"Lost_PresetsMenu(client);"
		);
	});

	test("the docs and the help have the limit", () => {
		expect(read("apps/fumadocs/content/docs/economy/titan-plus.mdx")).toContain(
			`Save up to ${LOST_PRESETS_MAX} setups`
		);
		expect(
			read("apps/server/src/services/support/help/pack/plus.ts")
		).toContain(`${LOST_PRESETS_MAX} presets of your setup`);
	});
});
