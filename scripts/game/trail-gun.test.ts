// The Titan+ trail gun (titan-plus/trailgun.sp, #376): source pins. Its props
// must stay harmless debris, its limits must stay in place, and the docs must
// say what the plugin does. `bun run game:test`.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { GAME_PERKS } from "../../apps/web/src/components/commerce/plus-perks";
import { readGameModes } from "./modes-ini";
import { ROOT } from "./plugin-deps";

const read = (rel: string) =>
	readFileSync(join(ROOT, rel), "utf8").replaceAll("\r\n", "\n");
const SCRIPTING = "game/tf/addons/sourcemod/scripting";

const plugin = read(`${SCRIPTING}/titan-plus.sp`);
const gun = read(`${SCRIPTING}/titan-plus/trailgun.sp`);
const props = read(`${SCRIPTING}/titan-plus/trailgun_models.sp`);
const docs = read("apps/fumadocs/content/docs/economy/titan-plus.mdx");

const MODEL = /^\t"(?<model>models\/[^"]+)",?$/gmu;
const MODEL_PATH = /^models\/[a-z0-9_/]+\.mdl$/u;
const SPAWNFLAGS = /#define TRAILGUN_SPAWNFLAGS "(?<flags>\d+)"/u;
const MISLEADING = /medkit|ammo|explode/u;
const MODES_OFF = /"titan_plus_trailgun_modes_off", "(?<ids>[^"]*)"/u;
const VALUES =
	/", "(?<value>[^"]*)", ".*", _, true, (?<min>[\d.]+), true, (?<max>[\d.]+)\);$/u;
const SPACES = /\s+/u;

/** Default, lowest and highest value of a titan_plus_trailgun_* setting. */
const setting = (name: string) => {
	const line = gun
		.split("\n")
		.find((l) => l.includes(`CreateConVar("${name}"`));
	const values = VALUES.exec(line ?? "")?.groups;
	expect(values, name).toBeDefined();
	return {
		max: Number(values?.max),
		min: Number(values?.min),
		value: Number(values?.value),
	};
};

describe("trail gun (#376)", () => {
	test("launches many different TF2 props, each listed once", () => {
		const models = [...props.matchAll(MODEL)].map((m) => m.groups?.model ?? "");
		expect(models.length).toBeGreaterThanOrEqual(40);
		expect(new Set(models).size).toBe(models.length);
		for (const model of models) {
			expect(model).toMatch(MODEL_PATH);
			// These look like a pickup or go off when hit.
			expect(model).not.toMatch(MISLEADING);
		}
		expect(models).toContain("models/props_gameplay/ball001.mdl");
		expect(models).toContain("models/props_halloween/pumpkin_01.mdl");
	});

	test("a prop is debris that does and takes no damage", () => {
		const flags = Number(SPAWNFLAGS.exec(gun)?.groups?.flags);
		expect(flags).toBe(2 + 4 + 512);
		expect(gun).toContain('"overridescript", "mass,1"');
		expect(gun).toContain('Prop_Data, "m_takedamage", 0');
	});

	test("a cooldown, limits and a lifetime keep the props few", () => {
		expect(setting("titan_plus_trailgun").value).toBe(1);
		expect(setting("titan_plus_trailgun_cooldown").min).toBeGreaterThan(0);
		const server = setting("titan_plus_trailgun_server");
		expect(gun).toContain(`#define TRAILGUN_MAX ${server.max} `);
		expect(gun).toContain("!Titan_CanSpawnEntity()");
		expect(gun).toContain("Titan_KillEntityIn(prop, s_cvSeconds.FloatValue)");
		expect(gun).toContain('HookEvent("teamplay_round_win", TrailGun_OnRound');
		expect(plugin).toContain("TrailGun_ResetClient(client);");
		expect(plugin).toContain(
			"public void OnPluginEnd()\n{\n\tTrailGun_RemoveAll();"
		);
	});

	test("the docs quote the limits of the plugin", () => {
		const cooldown = setting("titan_plus_trailgun_cooldown").value;
		const player = setting("titan_plus_trailgun_player").value;
		const seconds = setting("titan_plus_trailgun_seconds").value;
		const server = setting("titan_plus_trailgun_server").value;
		expect(docs).toContain(
			`One prop every ${cooldown} seconds, and up to ${player} of yours at a time. A prop disappears after ${seconds} seconds`
		);
		expect(docs).toContain(`A server holds up to ${server} props.`);
	});

	test("it is off in modes that exist, Mann vs. Machine first", () => {
		const known = readGameModes(ROOT).modes.map((mode) => mode.id);
		const ids = (MODES_OFF.exec(gun)?.groups?.ids ?? "").split(SPACES);
		expect(ids).toContain("mvm");
		expect(new Set(ids).size).toBe(ids.length);
		for (const id of ids) {
			expect(known).toContain(id);
		}
		expect(gun).toContain('GameRules_GetProp("m_bPlayingMannVsMachine")');
	});

	test("right click keeps its job, and the docs list who has one", () => {
		for (const name of [
			"TFClass_Spy",
			"TFClass_DemoMan",
			"TrailGun_NearOwnBuilding(client)",
			'"tf_weapon_bat_wood"',
			'"tf_weapon_bat_giftwrap"',
			'"tf_weapon_fists"',
		]) {
			expect(gun, name).toContain(name);
		}
		const section = docs.split("\n## Trail gun\n")[1]?.split("\n## ")[0] ?? "";
		for (const name of ["Spy", "Demoman", "Engineer", "Scout", "Heavy"]) {
			expect(section, name).toContain(`| ${name} |`);
		}
	});

	test("the perk is on the Titan+ page, with its command", () => {
		const perk = GAME_PERKS.find((p) => p.title === "Trail gun");
		expect(perk?.command).toBe("!propgun");
		expect(gun).toContain('RegConsoleCmd("sm_propgun"');
	});
});
