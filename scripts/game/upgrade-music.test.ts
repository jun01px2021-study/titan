// Upgrade station music (game/tf/addons/sourcemod/scripting/titan-effects/
// upgrademusic.sp, issue #1448) plays to its owner only while they are in an
// MvM upgrade station. It must stop on every way out: leaving, the wave start,
// death, a team change, a disconnect and the plugin's end; and spawn music
// gives way while it plays. `bun run game:test`.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const STOPS = /^#define UPGRADEMUSIC_STOPS 2$/mu;
const STOP_LOOP = /for \([^)]*UPGRADEMUSIC_STOPS[^)]*\)\s*\{\s*StopSound\(/u;
const STOP_THEN_SPAWN =
	/UpgradeMusic_Stop\(client\);\s*SpawnMusic_Update\(client\);/u;

const SCRIPTING = join(
	import.meta.dir,
	"..",
	"..",
	"game",
	"tf",
	"addons",
	"sourcemod",
	"scripting"
);
const MUSIC = readFileSync(
	join(SCRIPTING, "titan-effects", "upgrademusic.sp"),
	"utf8"
);
const PLUGIN = readFileSync(join(SCRIPTING, "titan-effects.sp"), "utf8");

/** The text of a function, up to the brace that closes it at column 0. */
function body(source: string, signature: string): string {
	const start = source.indexOf(signature);
	const end = source.indexOf("\n}", start);
	if (start < 0 || end < 0) {
		throw new Error(`missing ${signature}`);
	}
	return source.slice(start, end);
}

describe("upgrade station music (#1448)", () => {
	test("it plays to the owner only, at their volume, and not when muted", () => {
		const play = body(MUSIC, "static void UpgradeMusic_Play(");
		expect(play).toContain("EmitSoundToClient(client,");
		expect(play).toContain("g_fUpgradeMusicVolume[client]");
		expect(body(MUSIC, "static bool UpgradeMusic_Track(")).toContain(
			"g_Settings[client].mute"
		);
	});

	test("the first track plays from the game's own files", () => {
		expect(MUSIC).toContain(
			'#define UPGRADEMUSIC_STOCK_SAMPLE "items/tf_music_upgrade_machine.wav"'
		);
	});

	test("the stop covers this loop's copy and the last one", () => {
		expect(MUSIC).toMatch(STOPS);
		expect(body(MUSIC, "void UpgradeMusic_Stop(")).toMatch(STOP_LOOP);
	});

	test("leaving the station, death and a team change stop it", () => {
		expect(body(MUSIC, "static bool UpgradeMusic_InStation(")).toContain(
			'"m_bInUpgradeZone"'
		);
		expect(body(MUSIC, "public Action Timer_UpgradeMusicCheck(")).toContain(
			"UpgradeMusic_Update(client);"
		);
		expect(body(MUSIC, "public void Event_UpgradeMusicDeath(")).toContain(
			"UpgradeMusic_Stop("
		);
		expect(body(MUSIC, "public void Event_UpgradeMusicTeam(")).toContain(
			"UpgradeMusic_Stop("
		);
	});

	test("a wave start keeps it quiet until the player leaves the station", () => {
		expect(MUSIC).toContain('HookEvent("mvm_begin_wave"');
		expect(body(MUSIC, "public void Event_UpgradeMusicWave(")).toContain(
			"g_bUpgradeMusicHeld[client] = true;"
		);
		expect(body(MUSIC, "void UpgradeMusic_Update(")).toContain(
			"g_bUpgradeMusicHeld[client] = false;"
		);
	});

	test("spawn music comes back after it, but not from the stop itself", () => {
		expect(body(MUSIC, "void UpgradeMusic_Update(")).toMatch(STOP_THEN_SPAWN);
		expect(body(MUSIC, "void UpgradeMusic_Stop(")).not.toContain("SpawnMusic_");
	});

	test("map start, disconnect and plugin end reset it", () => {
		expect(body(PLUGIN, "void OnMapStart(")).toContain(
			"UpgradeMusic_OnMapStart();"
		);
		expect(body(PLUGIN, "void OnClientDisconnect(")).toContain(
			"UpgradeMusic_Stop(client);"
		);
		expect(body(PLUGIN, "void OnPluginEnd(")).toContain(
			"UpgradeMusic_StopAll();"
		);
	});
});
