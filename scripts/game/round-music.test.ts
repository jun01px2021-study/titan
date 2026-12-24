// Round Start Music and Round Music (game/tf/addons/sourcemod/scripting/
// titan-effects/roundstart.sp and roundmusic.sp, issue #305): who hears them,
// when they stop, and that the listener's settings are respected. The tracks
// are compared in entrance-spray-sounds.test.ts. `bun run game:test`.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const SCRIPTING = join(
	import.meta.dir,
	"..",
	"..",
	"game/tf/addons/sourcemod/scripting"
);
const read = (rel: string) =>
	readFileSync(join(SCRIPTING, rel), "utf8").replaceAll("\r\n", "\n");

const START = read("titan-effects/roundstart.sp");
const MUSIC = read("titan-effects/roundmusic.sp");
const PLUGIN = read("titan-effects.sp");
const CACHE = read("titan-effects/cache.sp");
const STOP_LOOP = /for \([^)]*ROUNDMUSIC_STOPS[^)]*\)\s*\{\s*StopSound\(/u;

/** The text of a function, up to the brace that closes it at column 0. */
function body(source: string, signature: string): string {
	const start = source.indexOf(signature);
	const end = source.indexOf("\n}", start);
	if (start < 0 || end < 0) {
		throw new Error(`missing ${signature}`);
	}
	return source.slice(start, end);
}

describe("round start music (#305)", () => {
	test("a random owner in the round is picked", () => {
		const pick = body(START, "static int RoundStart_RandomOwner(");
		expect(pick).toContain("GetClientTeam(i) > 1");
		expect(pick).toContain("GetRandomInt(0, count - 1)");
	});

	test("it reaches only players who want it, at their volume", () => {
		const wants = body(START, "static bool RoundStart_Wants(");
		expect(wants).toContain("g_Settings[client].roundStartMusic");
		expect(wants).toContain("!g_Settings[client].mute");
		const play = body(START, "static void RoundStart_Play(");
		expect(play).toContain("if (!RoundStart_Wants(i))");
		expect(play).toContain("g_Settings[i].volume * ROUNDSTART_VOLUME");
	});

	test("not while waiting for players, in MvM or in Slender Fortress", () => {
		const timer = body(START, "public Action Timer_RoundStartMusic(");
		expect(timer).toContain("Titan_IsMvM()");
		expect(timer).toContain("TitanSlender_IsRunning()");
		expect(timer).toContain('"m_bInWaitingForPlayers"');
		expect(timer).toContain("s_fRoundStartFreeAt");
	});

	test("it ends by itself, with the round and when turned off", () => {
		expect(body(START, "static void RoundStart_Play(")).toContain(
			"Timer_RoundStartMusicEnd"
		);
		expect(body(START, "public void Event_RoundStartMusicOver(")).toContain(
			"RoundStart_StopAll();"
		);
		expect(body(START, "void RoundStart_OnLoadoutChanged(")).toContain(
			"RoundStart_Stop(client);"
		);
	});

	test("it is off until a player's settings are known", () => {
		expect(body(CACHE, "void Cache_Reset(")).toContain(
			"g_Settings[client].roundStartMusic = false;"
		);
		expect(body(CACHE, "void Cache_Load(")).toContain(
			'Cache_Setting(client, "roundStartMusic", true)'
		);
		expect(read("titan-players/settings.sp")).toContain('"roundStartMusic"');
	});

	test("spawn music gives way", () => {
		expect(
			body(read("titan-effects/spawnmusic.sp"), "void SpawnMusic_Update(")
		).toContain("RoundStart_IsPlaying(client)");
	});
});

describe("round music (#305)", () => {
	test("it plays to the owner only", () => {
		const play = body(MUSIC, "static void RoundMusic_Play(");
		expect(play).toContain("EmitSoundToClient(client,");
		expect(play).not.toContain("MaxClients");
		expect(play).toContain("g_fRoundMusicVolume[client] * ROUNDMUSIC_VOLUME");
	});

	test("only while they fight and want to hear it", () => {
		const may = body(MUSIC, "static bool RoundMusic_MayPlay(");
		for (const part of [
			"!g_Settings[client].mute",
			"IsPlayerAlive(client)",
			"RoundMusic_RoundRuns()",
			"!UpgradeMusic_IsPlaying(client)",
			"!RoundStart_IsPlaying(client)",
			"!SpawnMusic_InOwnSpawn(client)",
		]) {
			expect(may).toContain(part);
		}
		expect(body(MUSIC, "static bool RoundMusic_RoundRuns(")).toContain(
			"!TitanSlender_IsRunning()"
		);
	});

	test("death, a team change and the round's end stop both copies", () => {
		for (const event of ["Death", "Team"]) {
			expect(body(MUSIC, `public void Event_RoundMusic${event}(`)).toContain(
				"RoundMusic_Stop(client);"
			);
		}
		expect(body(MUSIC, "public void Event_RoundMusicOver(")).toContain(
			"RoundMusic_StopAll();"
		);
		expect(MUSIC).toContain("#define ROUNDMUSIC_STOPS 2\n");
		expect(body(MUSIC, "void RoundMusic_Stop(")).toMatch(STOP_LOOP);
	});

	test("map start, disconnect and plugin end reset it", () => {
		expect(body(PLUGIN, "void OnMapStart(")).toContain(
			"RoundMusic_OnMapStart();"
		);
		expect(body(PLUGIN, "void OnClientDisconnect(")).toContain(
			"RoundMusic_Stop(client);"
		);
		const end = body(PLUGIN, "void OnPluginEnd(");
		expect(end).toContain("RoundMusic_StopAll();");
		expect(end).toContain("RoundStart_StopAll();");
	});
});
