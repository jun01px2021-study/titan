// titan-ma-balance: the weapons players voted off the Machine Attacks maps (titantf/titan#1706).
//
// The ban list is one of the lists of titan.tf's Balance Workshop. ma-weapon-bans (titantf/Machine-Attacks) takes the
// weapons away and is built without titan-api, so this plugin brings it the list: a few seconds into a map it asks
// titan.tf, writes data/ma_weapon_bans.txt and runs ma_weapon_bans_reload. A change is in use from the next map
// change on. The file stays, so the last list also counts while the website cannot be reached; without it
// ma-weapon-bans uses the list it is built with.
//
// Only the Machine Attacks map configs load ma-weapon-bans: while its command is missing, nothing is asked.
// titan-api and the JSON extension are optional. Built by setup.sh with TITAN_GAMEMODES=mvm.
//
// Server log: "ma-bans list: version 3 from titan.tf, 5 weapons banned"; ma-weapon-bans then logs their names.
#pragma semicolon 1
#pragma newdecls required
#include <sourcemod>
#include <titan/version>
#include <titan/common/tag>
#undef REQUIRE_PLUGIN
#undef REQUIRE_EXTENSIONS
#include <titan/api>
#define REQUIRE_EXTENSIONS
#define REQUIRE_PLUGIN

#define LIST_PATH    "/balance/ma-bans"
#define LOADED_PATH  "/balance/ma-bans/loaded"
#define BANS_FILE    "data/ma_weapon_bans.txt" // as BANS_FILE in Machine-Attacks' ma_ban_list.inc
#define BANS_RELOAD  "ma_weapon_bans_reload"
#define ASK_AFTER    5.0   // seconds after the configs: the map's own config has loaded ma-weapon-bans by then
#define ASK_UNTIL    120.0 // later in a map no weapon is taken away that was allowed at its start
#define CHAT_AFTER   45.0  // most players are back from the map change
#define CHAT_NAMES   3
#define NAME_LEN     64    // these three as ma-weapon-bans reads them
#define REASON_LEN   192
#define IDS_LEN      256

bool g_bMap;      // this map's configs are in
bool g_bAsking;   // a question is planned or on its way
bool g_bAnswered; // this map's answer is in

public Plugin myinfo =
{
	name = "Titan Machine Attacks Balance",
	author = "Titan",
	description = "Brings the weapon bans players voted for to the Machine Attacks maps",
	version = TITAN_VERSION,
	url = "https://titan.tf"
};

public APLRes AskPluginLoad2(Handle myself, bool late, char[] error, int err_max)
{
	// Without the JSON extension the plugin still loads and does nothing.
	MarkNativeAsOptional("JSONObject.JSONObject");
	MarkNativeAsOptional("JSONObject.Get");
	MarkNativeAsOptional("JSONObject.GetInt");
	MarkNativeAsOptional("JSONObject.GetString");
	MarkNativeAsOptional("JSONObject.HasKey");
	MarkNativeAsOptional("JSONObject.SetInt");
	MarkNativeAsOptional("JSONArray.Get");
	MarkNativeAsOptional("JSONArray.GetString");
	MarkNativeAsOptional("JSONArray.Length.get");
	return APLRes_Success;
}

public void OnConfigsExecuted()
{
	g_bMap = true;
	Plan();
}

public void OnMapEnd()
{
	g_bMap = false;
	g_bAsking = false;
	g_bAnswered = false;
}

/** titan-api starts later than this plugin, or the website was away for a moment. */
public void TitanAPI_OnReady()
{
	Plan();
}

public void TitanAPI_OnStateChanged(TitanApiState oldState, TitanApiState newState)
{
	if (newState == TitanApi_Online)
	{
		Plan();
	}
}

static void Plan()
{
	if (g_bMap && !g_bAsking && !g_bAnswered)
	{
		g_bAsking = true;
		CreateTimer(ASK_AFTER, Timer_Ask, _, TIMER_FLAG_NO_MAPCHANGE);
	}
}

static bool CanAsk()
{
	return CommandExists(BANS_RELOAD) && GetGameTime() <= ASK_UNTIL && LibraryExists(TITAN_API_LIBRARY)
		&& GetFeatureStatus(FeatureType_Native, "TitanAPI_Get") == FeatureStatus_Available
		&& GetFeatureStatus(FeatureType_Native, "JSONObject.Get") == FeatureStatus_Available;
}

public Action Timer_Ask(Handle timer)
{
	g_bAsking = false;
	if (CanAsk())
	{
		g_bAsking = true;
		TitanAPI_Get(LIST_PATH, null, OnList);
	}
	return Plugin_Stop;
}

public void OnList(int httpStatus, JSON body, const char[] error, any data)
{
	g_bAsking = false;
	if (httpStatus != 200 || body == null)
	{
		LogMessage("ma-bans list: no answer from titan.tf (%d %s), the last one stays", httpStatus, error);
		return;
	}
	if (!CanAsk())
	{
		return; // the map changed meanwhile
	}

	JSONObject list = view_as<JSONObject>(body);
	if (!list.HasKey("version") || !list.HasKey("weapons"))
	{
		LogError("ma-bans list: titan.tf's answer has no list in it, the last one stays");
		return;
	}
	g_bAnswered = true;
	int version = list.GetInt("version");
	int banned = Save(list, version);
	if (banned == -1)
	{
		return;
	}
	LogMessage("ma-bans list: version %d from titan.tf, %d weapons banned", version, banned);
	ServerCommand(BANS_RELOAD);
	Report(version);
	PlanChat(list);
}

/** Writes the file ma-weapon-bans reads. Returns the number of banned weapons, -1: not written, the old file stays. */
static int Save(JSONObject list, int version)
{
	KeyValues kv = new KeyValues("weapon_bans");
	kv.SetNum("version", version);
	JSONArray weapons = view_as<JSONArray>(list.Get("weapons"));
	int count = weapons.Length;
	for (int i = 0; i < count; i++)
	{
		JSONObject weapon = view_as<JSONObject>(weapons.Get(i));
		AddWeapon(kv, i + 1, weapon);
		delete weapon;
	}
	delete weapons;

	// Beside the old file first, so a server that stops halfway keeps a whole one.
	char path[PLATFORM_MAX_PATH], fresh[PLATFORM_MAX_PATH];
	BuildPath(Path_SM, path, sizeof(path), BANS_FILE);
	FormatEx(fresh, sizeof(fresh), "%s.new", path);
	bool saved = kv.ExportToFile(fresh) && RenameFile(path, fresh);
	delete kv;
	if (!saved)
	{
		LogError("ma-bans list: could not write %s", path);
		return -1;
	}
	return count;
}

static void AddWeapon(KeyValues kv, int number, JSONObject weapon)
{
	char section[12], name[NAME_LEN], reason[REASON_LEN], ids[IDS_LEN], id[16];
	weapon.GetString("name", name, sizeof(name));
	weapon.GetString("reason", reason, sizeof(reason));
	TitanAPI_SanitizeRemoteText(name, sizeof(name));
	TitanAPI_SanitizeRemoteText(reason, sizeof(reason));
	JSONArray keys = view_as<JSONArray>(weapon.Get("keys"));
	for (int i = 0; i < keys.Length; i++)
	{
		keys.GetString(i, id, sizeof(id));
		Format(ids, sizeof(ids), "%s%s%s", ids, i ? " " : "", id);
	}
	delete keys;

	IntToString(number, section, sizeof(section));
	kv.JumpToKey(section, true);
	kv.SetString("name", name);
	kv.SetString("ids", ids);
	kv.SetString("reason", reason);
	kv.GoBack();
}

/** Tells the website which version is in use here. */
static void Report(int version)
{
	if (GetFeatureStatus(FeatureType_Native, "TitanAPI_Post") != FeatureStatus_Available)
	{
		return;
	}
	JSONObject report = new JSONObject();
	report.SetInt("version", version);
	TitanAPI_Post(LOADED_PATH, report, OnReported);
	delete report;
}

public void OnReported(int httpStatus, JSON body, const char[] error, any data)
{
	if (httpStatus != 200)
	{
		LogMessage("ma-bans list: titan.tf did not take the report (%d %s)", httpStatus, error);
	}
}

/** One line for everyone when this map has other bans than the last one. */
static void PlanChat(JSONObject list)
{
	if (!list.HasKey("changed"))
	{
		return;
	}
	JSONArray changed = view_as<JSONArray>(list.Get("changed"));
	int count = changed.Length;
	char names[160], name[NAME_LEN];
	for (int i = 0; i < count && i < CHAT_NAMES; i++)
	{
		changed.GetString(i, name, sizeof(name));
		Format(names, sizeof(names), "%s%s%s", names, i ? ", " : "", name);
	}
	delete changed;
	if (count == 0)
	{
		return;
	}
	if (count > CHAT_NAMES)
	{
		Format(names, sizeof(names), "%s and %d more", names, count - CHAT_NAMES);
	}
	TitanAPI_SanitizeRemoteText(names, sizeof(names));
	DataPack pack;
	CreateDataTimer(CHAT_AFTER, Timer_Chat, pack, TIMER_FLAG_NO_MAPCHANGE);
	pack.WriteString(names);
}

public Action Timer_Chat(Handle timer, DataPack pack)
{
	char names[160];
	pack.Reset();
	pack.ReadString(names, sizeof(names));
	PrintToChatAll(TITAN_TAG ... "Weapon bans changed: %s. Type !weaponbans for the list.", names);
	return Plugin_Stop;
}
