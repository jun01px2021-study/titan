// MvM robot scaling below 6 defenders (titantf/titan#1073, on top of #615): fewer plain robots
// per wave, fewer alive at once, the wave bar and the chat line. Source pins; the pure cases
// (which robot stays, the alive limit) are in tests/test-titan-mvm.sp. `bun run game:test`.
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const GAME = join(import.meta.dir, "..", "..", "game");
const SCRIPTING = join(GAME, "tf", "addons", "sourcemod", "scripting");
const read = (rel: string) =>
	readFileSync(join(SCRIPTING, rel), "utf8").replaceAll("\r\n", "\n");
const main = read("titan-mvm.sp");
const scale = read("titan-mvm/scale.sp");
const wave = read("titan-mvm/scale-wave.sp");
const pure = read("titan-mvm/scale-pure.sp");
const sm = read("tests/test-titan-mvm.sp");
const COUNT_CVAR =
	/CreateConVar\("titan_mvm_scale_count", "10", "[^"]+", _, true, 0\.0, true, 15\.0\)/u;
const ALIVE_CVAR =
	/CreateConVar\("titan_mvm_scale_alive", "10", "[^"]+", _, true, 0\.0, true, 10\.0\)/u;
const DEFENDERS_CVAR =
	/CreateConVar\("titan_mvm_scale_defenders", "0", "Tests: [^"]+", _, true, 0\.0, true, 10\.0\)/u;
const NEW_CVARS = /titan_mvm_scale_(?:count|alive|defenders)\b/u;

/** The body of the function whose head is `head`, up to its closing brace. */
function body(source: string, head: string) {
	const start = source.indexOf(head);
	expect(start).toBeGreaterThanOrEqual(0);
	return source.slice(start, source.indexOf("\n}\n", start));
}

/** Every file under `dir` (recursive). */
function files(dir: string): string[] {
	return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
		entry.isDirectory() ? files(join(dir, entry.name)) : [join(dir, entry.name)]
	);
}

describe("MvM scale-down below 6 defenders (#1073)", () => {
	test("scale-pure.sp, scale.sp and scale-wave.sp are included in order, the pure part also by the SourceMod test", () => {
		const pureAt = main.indexOf('#include "titan-mvm/scale-pure.sp"');
		expect(pureAt).toBeGreaterThan(0);
		expect(main.indexOf('#include "titan-mvm/scale.sp"')).toBeGreaterThan(
			pureAt
		);
		expect(main.indexOf('#include "titan-mvm/scale-wave.sp"')).toBeGreaterThan(
			main.indexOf('#include "titan-mvm/scale.sp"')
		);
		expect(sm).toContain('#include "../titan-mvm/scale-pure.sp"');
		expect(pure).not.toContain("ConVar");
		expect(pure).not.toContain("GetEntProp");
	});

	test("the convars default in code: 10% fewer robots and alive per missing defender", () => {
		expect(scale).toContain(
			'CreateConVar("titan_mvm_scale_count", "10", "Percent fewer plain robots per wave per defender below 6'
		);
		expect(scale).toMatch(COUNT_CVAR);
		expect(scale).toMatch(ALIVE_CVAR);
		expect(scale).toMatch(DEFENDERS_CVAR);
	});

	test("no map config sets the new convars (plugin-pull does not install configs)", () => {
		const configs = [join(GAME, "custom", "mvm"), join(GAME, "tf", "cfg")];
		for (const dir of configs) {
			for (const file of files(dir).filter((name) => name.endsWith(".cfg"))) {
				expect({
					file,
					set: NEW_CVARS.test(readFileSync(file, "utf8")),
				}).toEqual({
					file,
					set: false,
				});
			}
		}
	});

	test("only plain robots are cut: no giants, tanks, support or mission robots", () => {
		const canCut = body(pure, "bool Scale_CanCut(int flags)");
		for (const flag of [
			"MVM_CLASS_FLAG_SUPPORT",
			"MVM_CLASS_FLAG_MISSION",
			"MVM_CLASS_FLAG_MINIBOSS",
			"MVM_CLASS_FLAG_SUPPORT_LIMITED",
		]) {
			expect(canCut).toContain(flag);
		}
		expect(canCut).toContain("(flags & MVM_CLASS_FLAG_NORMAL) != 0");
		const spawn = body(wave, "public void Frame_ScaleSpawn(any userid)");
		expect(spawn).toContain(
			'GetEntProp(client, Prop_Send, "m_bIsMiniBoss") == 0'
		);
		expect(spawn).toContain(
			"Scale_Keeps(index, g_iScaleKindTotal[kind], g_iScaleKeep)"
		);
		expect(spawn).toContain("ForcePlayerSuicide(client);");
		// An icon a giant, support or mission entry shares is never cut.
		expect(body(wave, "static bool Scale_PlanWave(int defenders)")).toContain(
			"!Scale_CanCut(flags[other]) && StrEqual(icons[other], icons[slot])"
		);
	});

	test("a cut robot has no kill feed line and no ragdoll, and the wave bar shows the robots that stay", () => {
		expect(scale).toContain(
			'HookEvent("player_death", Event_ScaleDeath, EventHookMode_Pre);'
		);
		const death = body(wave, "public Action Event_ScaleDeath(");
		expect(death).toContain("event.BroadcastDisabled = true;");
		expect(death).toContain("TF_DEATHFLAG_DEADRINGER");
		expect(body(wave, "public void Frame_ScaleCutDead(any userid)")).toContain(
			"RemoveEntity(ragdoll);"
		);
		const bar = body(wave, "static void Scale_WriteBar()");
		expect(bar).toContain(
			"Scale_KindStay(g_iScaleKindTotal[kind], g_iScaleKindSpawned[kind], g_iScaleKindKept[kind], g_iScaleKeep) - g_iScaleKindKeptDead[kind]"
		);
		expect(bar).toContain('"m_nMannVsMachineWaveClassCounts"');
		expect(bar).toContain('"m_nMannVsMachineWaveEnemyCount"');
	});

	test("fewer alive at once, never under the mission's biggest group, put back at a map end and unload", () => {
		expect(body(scale, "static int Scale_AliveFor(int defenders)")).toContain(
			"Scale_AliveCap(g_iScaleAliveBase, defenders, g_cvScaleAlive.FloatValue, Scale_PopLeast())"
		);
		expect(body(scale, "static int Scale_PopLeast()")).toContain(
			"g_iScalePopLeast = most + 1;"
		);
		expect(body(scale, "void Scale_Reset()")).toContain(
			"Scale_SetAlive(g_iScaleAliveBase);"
		);
		expect(body(main, "public void OnMapEnd()")).toContain("Scale_Reset();");
		expect(body(main, "public void OnPluginEnd()")).toContain("Scale_Reset();");
		expect(body(main, "public void OnClientDisconnect(int client)")).toContain(
			"Scale_OnDisconnect(client);"
		);
	});

	test("the wave size follows defenders who join during the wave, only up", () => {
		expect(body(scale, "void Scale_Update()")).toContain(
			"Scale_WaveDefenders(defenders);"
		);
		const raise = body(wave, "void Scale_WaveDefenders(int defenders)");
		expect(raise).toContain("defenders <= g_iScaleWaveDefenders");
		expect(raise).toContain("keep <= g_iScaleKeep");
		expect(raise).toContain("g_iScaleKeep = keep;");
		expect(raise).toContain("Scale_Recount();");
		expect(raise).toContain("Scale_WriteBar();");
		expect(body(wave, "static void Scale_Recount()")).toContain(
			"g_iScaleEnemies = g_iScaleEnemiesAll - (g_iScalePlain - g_iScaleStay);"
		);
		// Frame_ScaleSpawn asks Scale_Keeps with the percent of the moment.
		expect(body(wave, "public void Frame_ScaleSpawn(any userid)")).toContain(
			"g_iScaleKindKept[kind]++;"
		);
	});

	test("the wave start says what changed and logs it for every defender count", () => {
		const start = body(wave, "void Scale_StartWave(bool retried)");
		// No wave bar even a frame later: no "0 of 0 robots" line.
		expect(start).toContain("defenders < SCALE_BASE && planned");
		expect(start).toContain(
			'"\\x07ADFF2FRobots at %d%% health and %d%% damage, %d of %d robots this wave, at most %d at once, for %d defender%s."'
		);
		expect(start).toContain(
			'LogMessage("MvM scale wave %d start: %d defenders, %d of %d robots'
		);
		expect(wave).toContain(
			'LogMessage("MvM scale wave %d end (%s): %d robots cut at spawn'
		);
	});
});
