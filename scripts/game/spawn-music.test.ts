// Spawn music (game/tf/addons/sourcemod/scripting/titan-effects/spawnmusic.sp,
// issue #305) plays to its owner only while they are in their spawn room, and
// must stop on every way out: leaving the room, death, a team change, a
// disconnect and the plugin's end. A stop message silences only one playing
// copy (#650), so the stop is sent for this loop's copy and the last one.
// `bun run game:test`.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const STOPS = /^#define SPAWNMUSIC_STOPS 2$/mu;
const STOP_LOOP = /for \([^)]*SPAWNMUSIC_STOPS[^)]*\)\s*\{\s*StopSound\(/u;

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
	join(SCRIPTING, "titan-effects", "spawnmusic.sp"),
	"utf8"
);
const PLUGIN = readFileSync(join(SCRIPTING, "titan-effects.sp"), "utf8");

function body(source: string, signature: string): string {
	const start = source.indexOf(signature);
	if (start < 0) {
		throw new Error(`missing ${signature}`);
	}
	const open = source.indexOf("{", start);
	let depth = 0;
	for (let i = open; i < source.length; i += 1) {
		if (source[i] === "{") {
			depth += 1;
		} else if (source[i] === "}") {
			depth -= 1;
			if (depth === 0) {
				return source.slice(open, i + 1);
			}
		}
	}
	throw new Error(`unclosed ${signature}`);
}

describe("spawn music stops when its owner leaves spawn (#305)", () => {
	test("it plays to the owner only, and not without the content pack", () => {
		const play = body(MUSIC, "static void SpawnMusic_Play(");
		expect(play).toContain("EmitSoundToClient(client,");
		expect(play).not.toContain("MaxClients");
		expect(body(MUSIC, "static bool SpawnMusic_Track(")).toContain(
			"g_Settings[client].mute"
		);
	});

	test("the stop covers this loop's copy and the last one", () => {
		expect(MUSIC).toMatch(STOPS);
		expect(body(MUSIC, "void SpawnMusic_Stop(")).toMatch(STOP_LOOP);
	});

	test("leaving the room, death and a team change stop it", () => {
		expect(MUSIC).toContain("SDKHook_EndTouchPost, Hook_SpawnMusicLeave");
		expect(body(MUSIC, "public void Hook_SpawnMusicLeave(")).toContain(
			"SpawnMusic_Update(client);"
		);
		expect(body(MUSIC, "void SpawnMusic_Update(")).toContain(
			"SpawnMusic_InOwnSpawn(client)"
		);
		expect(body(MUSIC, "public void Event_SpawnMusicDeath(")).toContain(
			"SpawnMusic_Stop("
		);
		expect(body(MUSIC, "public void Event_SpawnMusicTeam(")).toContain(
			"SpawnMusic_Stop("
		);
	});

	test("it gives way to upgrade station music (#1448)", () => {
		expect(body(MUSIC, "void SpawnMusic_Update(")).toContain(
			"!UpgradeMusic_IsPlaying(client)"
		);
	});

	test("rooms are hooked; disconnect and plugin end stop it", () => {
		expect(body(PLUGIN, "void OnEntityCreated(")).toContain(
			"SpawnMusic_OnEntityCreated(entity, classname);"
		);
		expect(body(PLUGIN, "void OnClientDisconnect(")).toContain(
			"SpawnMusic_Stop(client);"
		);
		expect(body(PLUGIN, "void OnPluginEnd(")).toContain(
			"SpawnMusic_StopAll();"
		);
	});
});
