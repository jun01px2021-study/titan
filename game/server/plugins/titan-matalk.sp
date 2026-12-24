// titan-matalk: shorter waits between the story lines of the Machine Attacks maps (titantf/titan#715).
// Before a map's entities spawn, its entity lump gets the edits of configs/ma-talk/<map>.cfg
// (game/custom/mvm/ma-talk, made by game/tests/missions/ma-talk/matalk.py): a new delay for an output
// of a story scene, or a new fadein, holdtime or fadeout of a game_text. An edit applies only where
// the map still has the old value, so a map that was updated keeps its own timing there. No file for
// a map: nothing happens. titan_matalk_enabled 0 turns it off from the next map.
// One log line per map with a file: "titan-matalk: <map> applied <n> of <total> talk timing edits".
// Music (titantf/titan#1345): the maps start their tracks (looping wavs, some on several entities at once)
// and never stop them, so tracks played over each other. On mvm_ma_ maps one track plays at a time: a new
// track stops the one before, a copy of the playing track within a second is dropped, and the mission end
// jingle (music/mvm_end_wave) and a new round stop the music. titan_matalk_music 0 leaves the maps' music
// alone. Tracks that players heard distorted play from our own files (#1882, titan-matalk/music.sp).
// Each stop and each tank spawn is a line in the game log ("titan-matalk: music ...", "titan-matalk:
// tank spawned ...").
// Built by setup.sh with TITAN_GAMEMODES=mvm.
#pragma semicolon 1
#pragma newdecls required
#include <sourcemod>
#include <sdktools>
#include <sdkhooks>
#include <titan/version>
#include <entitylump>

// Entity keyvalues are at most 1024 bytes (vbsp's MAX_VALUE).
#define VALUE_LEN 1024
#define KEY_LEN 64
#define SLOT_LEN 160
// Newer compiled maps separate the fields of an output with ESC instead of commas.
#define ESC '\x1B'
// The lump index chains of the lookup: by hammerid and by targetname.
#define CHAIN_ID 0
#define CHAIN_NAME 1

enum MatalkState
{
	State_NoMap,   // no map loaded since the plugin started
	State_NoFile,  // the map has no file: its own timing
	State_Off,     // titan_matalk_enabled 0 when the map loaded
	State_Broken,  // the file could not be read
	State_Applied
}

// The engine's sound flags (soundflags.h); SourceMod's SND_* enum numbers them 1, 2, 3 instead of bits.
#define FLAG_CHANGE_VOL (1 << 0)
#define FLAG_CHANGE_PITCH (1 << 1)
#define FLAG_STOP (1 << 2)
#define FLAG_SPAWNING (1 << 3)
#define FLAG_STOP_LOOPING (1 << 5)
// A second start of the playing track within this time is a copy on another entity of the same name.
#define COPY_WINDOW 1.0

enum struct Track
{
	int ref;
	float start;
	float again;   // when our own copy starts again
	float length;  // of our own copy, 0 = the map's own sound
	float volume;
	int level;
	int pitch;
	float pos[3];
	char sample[PLATFORM_MAX_PATH];  // lower case, without mixing marks: for comparing
	char played[PLATFORM_MAX_PATH];  // as the map played it: for stopping
}

enum struct OwnTrack
{
	char map[PLATFORM_MAX_PATH];  // the sound as the map names it, lower case
	char own[PLATFORM_MAX_PATH];  // our copy, below sound/
	float length;
}

ConVar g_cvEnabled;
ConVar g_cvMusic;
ArrayList g_hTracks;
ArrayList g_hOwn;  // the tracks of this map that play from our own files
bool g_bReplay;    // the plugin starts a track again: not a new one for the hook
bool g_bMaMap;
int g_iTanks;
MatalkState g_iState = State_NoMap;
char g_sMap[PLATFORM_MAX_PATH];
int g_iApplied;
int g_iTotal;
float g_fMilliseconds;

public Plugin myinfo =
{
	name        = "titan-matalk",
	author      = "titan",
	description = "Shorter waits between the story lines of the Machine Attacks maps",
	version     = TITAN_VERSION,
	url         = "https://github.com/titantf/titan"
};

public void OnPluginStart()
{
	g_cvEnabled = CreateConVar("titan_matalk_enabled", "1", "Shorter waits between Machine Attacks story lines (configs/ma-talk), read when a map loads (0 = the maps' own timing)", FCVAR_NONE, true, 0.0, true, 1.0);
	RegAdminCmd("sm_matalk_status", Command_Status, ADMFLAG_GENERIC, "Talk timing edits of the current map: applied and skipped");
	g_cvMusic = CreateConVar("titan_matalk_music", "1", "Machine Attacks maps play one music track at a time: a new track stops the one before, the mission end jingle and a new round stop it (0 = the maps' own music)", FCVAR_NONE, true, 0.0, true, 1.0);
	g_hTracks = new ArrayList(sizeof(Track));
	g_hOwn = new ArrayList(sizeof(OwnTrack));
	AddAmbientSoundHook(OnAmbientSound);
	HookEvent("teamplay_round_start", Event_RoundStart, EventHookMode_PostNoCopy);
	char map[PLATFORM_MAX_PATH];
	GetCurrentMap(map, sizeof(map));
	g_bMaMap = StrContains(map, "mvm_ma_", false) == 0;
}

public void OnMapStart()
{
	char map[PLATFORM_MAX_PATH];
	GetCurrentMap(map, sizeof(map));
	g_bMaMap = StrContains(map, "mvm_ma_", false) == 0;
	g_hTracks.Clear();
	g_iTanks = 0;
	Music_MapStart();
}

public void Event_RoundStart(Event event, const char[] name, bool dontBroadcast)
{
	g_iTanks = 0;
	if (g_bMaMap && g_cvMusic.BoolValue)
	{
		StopTracks("a new round", "");
	}
}

#include "titan-matalk/tank.sp"
#include "titan-matalk/music.sp"

// "#" and "*" in front of a sample are mixing marks, not part of its path.
void Bare(const char[] sample, char[] bare, int maxlen)
{
	int i;
	while (sample[i] == '#' || sample[i] == '*' || sample[i] == ')' || sample[i] == '^')
	{
		i++;
	}
	strcopy(bare, maxlen, sample[i]);
	for (int c = 0; bare[c] != '\0'; c++)
	{
		bare[c] = CharToLower(bare[c]);
	}
}

// A music track: the maps' own (ma_music*), the game's startup tracks, or music/ other than the wave jingles.
bool IsTrack(const char[] bare)
{
	return StrContains(bare, "ma_music") != -1 || StrContains(bare, "gamestartup") != -1
		|| (strncmp(bare, "music/", 6) == 0 && StrContains(bare, "mvm_") == -1);
}

// The jingles that end a mission or the round.
bool IsEnd(const char[] bare)
{
	return StrContains(bare, "mvm_end_wave") != -1 || StrContains(bare, "mvm_end_last_wave") != -1
		|| StrContains(bare, "mvm_lost_wave") != -1;
}

public Action OnAmbientSound(char sample[PLATFORM_MAX_PATH], int &entity, float &volume, int &level, int &pitch, float pos[3], int &flags, float &delay)
{
	if (!g_bMaMap || g_bReplay || !g_cvMusic.BoolValue)
	{
		return Plugin_Continue;
	}
	char bare[PLATFORM_MAX_PATH];
	Bare(sample, bare, sizeof(bare));
	if (flags & (FLAG_STOP | FLAG_STOP_LOOPING))
	{
		Forget(entity, bare);
		return Plugin_Continue;
	}
	// A volume or pitch change, or a looping sound sent again to a player who joins: no new start.
	if (flags & (FLAG_CHANGE_VOL | FLAG_CHANGE_PITCH | FLAG_SPAWNING))
	{
		return Plugin_Continue;
	}
	if (IsEnd(bare))
	{
		StopTracks("the mission end jingle", bare);
		return Plugin_Continue;
	}
	if (!IsTrack(bare))
	{
		return Plugin_Continue;
	}
	float now = GetGameTime();
	Track t;
	for (int i = 0; i < g_hTracks.Length; i++)
	{
		g_hTracks.GetArray(i, t);
		if (StrEqual(t.sample, bare) && now - t.start < COPY_WINDOW && EntRefToEntIndex(t.ref) != entity)
		{
			return Plugin_Stop;
		}
	}
	StopTracks("the next track", bare);
	t.ref = entity > 0 ? EntIndexToEntRef(entity) : entity;
	t.start = now;
	t.length = Music_Length(bare);
	t.again = now + t.length;
	t.volume = volume;
	t.level = level;
	t.pitch = pitch;
	t.pos[0] = pos[0];
	t.pos[1] = pos[1];
	t.pos[2] = pos[2];
	strcopy(t.sample, sizeof(t.sample), bare);
	strcopy(t.played, sizeof(t.played), sample);
	g_hTracks.PushArray(t);
	return Plugin_Continue;
}

// Before the map's entities exist: the lump is read once they spawn.
public void OnMapInit(const char[] mapName)
{
	strcopy(g_sMap, sizeof(g_sMap), mapName);
	g_iState = State_NoFile;
	g_iApplied = 0;
	g_iTotal = 0;
	g_fMilliseconds = 0.0;
	Music_ReadMap(mapName);

	char path[PLATFORM_MAX_PATH];
	BuildPath(Path_SM, path, sizeof(path), "configs/ma-talk/%s.cfg", mapName);
	if (!FileExists(path))
	{
		return;
	}
	if (!g_cvEnabled.BoolValue)
	{
		g_iState = State_Off;
		LogMessage("titan-matalk: off (titan_matalk_enabled 0), %s keeps its own timing", mapName);
		return;
	}
	KeyValues edits = new KeyValues("ma_talk");
	if (!edits.ImportFromFile(path))
	{
		delete edits;
		g_iState = State_Broken;
		LogError("titan-matalk: cannot read %s, %s keeps its own timing", path, mapName);
		return;
	}

	float start = GetEngineTime();
	StringMap heads = new StringMap();
	ArrayList next = new ArrayList(2, EntityLump.Length());
	StringMap done = new StringMap();
	IndexLump(heads, next);
	if (edits.GotoFirstSubKey())
	{
		do
		{
			g_iTotal++;
			if (ApplyEdit(edits, heads, next, done))
			{
				g_iApplied++;
			}
		}
		while (edits.GotoNextKey());
	}
	delete edits;
	delete heads;
	delete next;
	delete done;
	g_fMilliseconds = (GetEngineTime() - start) * 1000.0;
	g_iState = State_Applied;
	LogMessage("titan-matalk: %s applied %d of %d talk timing edits (%d skipped: map changed)", mapName, g_iApplied, g_iTotal, g_iTotal - g_iApplied);
}

// Every entity once: heads maps "#<hammerid>" and "@<targetname>" to the first lump index with it,
// next holds the following index of the same hammerid (block 0) or targetname (block 1), -1 at the end.
void IndexLump(StringMap heads, ArrayList next)
{
	char key[KEY_LEN], value[VALUE_LEN];
	for (int i = next.Length - 1; i >= 0; i--)
	{
		next.Set(i, -1, CHAIN_ID);
		next.Set(i, -1, CHAIN_NAME);
		EntityLumpEntry entry = EntityLump.Get(i);
		int keys = entry.Length;
		for (int k = 0; k < keys; k++)
		{
			entry.Get(k, key, sizeof(key), value, sizeof(value));
			if (StrEqual(key, "hammerid", false))
			{
				Link(heads, next, CHAIN_ID, value, i);
			}
			else if (StrEqual(key, "targetname", false))
			{
				Link(heads, next, CHAIN_NAME, value, i);
			}
		}
		delete entry;
	}
}

// Walked from the end of the lump, so each chain starts at the lowest index.
void Link(StringMap heads, ArrayList next, int chain, const char[] value, int index)
{
	char slot[SLOT_LEN];
	Slot(chain, value, slot, sizeof(slot));
	int head;
	if (heads.GetValue(slot, head))
	{
		next.Set(index, head, chain);
	}
	heads.SetValue(slot, index);
}

void Slot(int chain, const char[] value, char[] slot, int maxlen)
{
	FormatEx(slot, maxlen, "%s%s", chain == CHAIN_ID ? "#" : "@", value);
	for (int i = 1; slot[i] != '\0'; i++)
	{
		slot[i] = CharToLower(slot[i]);
	}
}

// One section of the file. The entity: its hammerid when "id" is set, else its targetname, and its class.
bool ApplyEdit(KeyValues edits, StringMap heads, ArrayList next, StringMap done)
{
	char id[32], name[KEY_LEN * 2], classname[KEY_LEN], key[KEY_LEN], old[VALUE_LEN], delay[32], value[VALUE_LEN];
	// KeyValues reads a value that looks like a decimal number as a float and gives it back as
	// "1.500000", so "old" "1.5" (a fadein or holdtime) is compared as a number (#715). Asked before
	// GetString: reading a float as a string turns the key into that string for good.
	bool numeric = edits.GetDataType("old") == KvData_Float;
	float oldNumber = numeric ? edits.GetFloat("old") : 0.0;
	edits.GetString("id", id, sizeof(id));
	edits.GetString("name", name, sizeof(name));
	edits.GetString("class", classname, sizeof(classname));
	edits.GetString("key", key, sizeof(key));
	edits.GetString("old", old, sizeof(old));
	edits.GetString("delay", delay, sizeof(delay));
	edits.GetString("new", value, sizeof(value));
	int chain = id[0] != '\0' ? CHAIN_ID : CHAIN_NAME;
	if (classname[0] == '\0' || key[0] == '\0' || (chain == CHAIN_NAME && name[0] == '\0') || (delay[0] == '\0' && value[0] == '\0'))
	{
		return false;
	}
	char slot[SLOT_LEN];
	Slot(chain, chain == CHAIN_ID ? id : name, slot, sizeof(slot));
	int i;
	if (!heads.GetValue(slot, i))
	{
		return false;
	}
	for (; i != -1; i = next.Get(i, chain))
	{
		EntityLumpEntry entry = EntityLump.Get(i);
		bool applied = IsClass(entry, classname) && EditEntry(entry, i, key, old, numeric, oldNumber, delay, value, done);
		delete entry;
		if (applied)
		{
			return true;
		}
	}
	return false;
}

bool IsClass(EntityLumpEntry entry, const char[] classname)
{
	char key[KEY_LEN], value[VALUE_LEN];
	int keys = entry.Length;
	for (int k = 0; k < keys; k++)
	{
		entry.Get(k, key, sizeof(key), value, sizeof(value));
		if (StrEqual(key, "classname", false))
		{
			return StrEqual(value, classname, false);
		}
	}
	return false;
}

// The first pair of this key with the old value that no edit of this map changed yet: an entity can
// have the same output several times, and the file has one edit for each.
bool EditEntry(EntityLumpEntry entry, int index, const char[] key, const char[] old, bool numeric, float oldNumber, const char[] delay, const char[] value, StringMap done)
{
	char pairKey[KEY_LEN], pairValue[VALUE_LEN], pair[24], updated[VALUE_LEN];
	int keys = entry.Length;
	for (int k = 0; k < keys; k++)
	{
		entry.Get(k, pairKey, sizeof(pairKey), pairValue, sizeof(pairValue));
		if (!StrEqual(pairKey, key, false) || !(SameValue(pairValue, old) || (numeric && SameNumber(pairValue, oldNumber))))
		{
			continue;
		}
		FormatEx(pair, sizeof(pair), "%d:%d", index, k);
		if (done.ContainsKey(pair))
		{
			continue;
		}
		if (delay[0] == '\0')
		{
			strcopy(updated, sizeof(updated), value);
		}
		else if (!NewDelay(pairValue, delay, updated, sizeof(updated)))
		{
			return false;
		}
		entry.Update(k, NULL_STRING, updated);
		done.SetValue(pair, true);
		return true;
	}
	return false;
}

// The map's value equals the file's, with ESC read as the comma the file writes.
bool SameValue(const char[] map, const char[] old)
{
	int i;
	for (; map[i] != '\0' && old[i] != '\0'; i++)
	{
		if (map[i] != old[i] && !(map[i] == ESC && old[i] == ','))
		{
			return false;
		}
	}
	return map[i] == old[i];
}

// The map's value is a plain number (all of it) equal to the file's.
bool SameNumber(const char[] map, float old)
{
	float number;
	int used = StringToFloatEx(map, number);
	return used > 0 && map[used] == '\0' && FloatAbs(number - old) <= 0.0001;
}

// "target,input,parameter,delay,times": the delay is the second-to-last field. The map's own
// separator stays, and the parameter may hold commas when the separator is ESC.
bool NewDelay(const char[] output, const char[] delay, char[] updated, int maxlen)
{
	char separator = FindCharInString(output, ESC) != -1 ? ESC : ',';
	int last = FindCharInString(output, separator, true);
	int before = last - 1;
	while (before >= 0 && output[before] != separator)
	{
		before--;
	}
	if (before < 0 || before + 1 + strlen(delay) + strlen(output[last]) >= maxlen)
	{
		return false;
	}
	strcopy(updated, before + 2, output);
	StrCat(updated, maxlen, delay);
	StrCat(updated, maxlen, output[last]);
	return true;
}

public Action Command_Status(int client, int args)
{
	switch (g_iState)
	{
		case State_NoMap:
		{
			ReplyToCommand(client, "titan-matalk: no map has loaded since the plugin started");
		}
		case State_NoFile:
		{
			ReplyToCommand(client, "titan-matalk: %s has no talk timing file, it keeps its own timing", g_sMap);
		}
		case State_Off:
		{
			ReplyToCommand(client, "titan-matalk: off (titan_matalk_enabled 0), %s keeps its own timing", g_sMap);
		}
		case State_Broken:
		{
			ReplyToCommand(client, "titan-matalk: the talk timing file of %s could not be read, it keeps its own timing", g_sMap);
		}
		case State_Applied:
		{
			ReplyToCommand(client, "titan-matalk: %s applied %d of %d talk timing edits (%d skipped: map changed) in %.1f ms", g_sMap, g_iApplied, g_iTotal, g_iTotal - g_iApplied, g_fMilliseconds);
		}
	}
	ReplyToCommand(client, "titan-matalk: titan_matalk_enabled %d (read when a map loads)", g_cvEnabled.IntValue);
	return Plugin_Handled;
}
