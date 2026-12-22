// titan-mvm: optional auto-upgrade (titantf/titan#817, #1327).
//
//   sm_autoupgrade   players: turns auto-upgrade on or off (the same switch as !settings > General)
//
// The choice is the account setting mvmAutoUpgrade (packages/contracts/src/player-settings.ts,
// !settings > General and the website), read through titan-api. It is off for every player who
// never turned it on.
// Where it is kept: the setting, while titan-api's settings have the key. A titan-api (or API
// server) without the key never stores it, and its next settings snapshot (a map change) drops a
// write made in game, so the choice read "off" again and nothing was bought (#1327). Then the
// clientprefs cookie titan_mvm_autoupgrade keeps it ("1" or "0"), and without cookies this session.
// The first time a player is seen with the key in titan-api's settings, a cookie "1" turns the
// setting on (once) and the cookie is cleared, so a later "off" in !settings stays off.
//
// While a player who turned it on stands in an upgrade station, alive on RED, their cash goes to
// their class's plan, in order: a step buys its upgrade one level at a time until TF2 turns it down
// (capped, or not for the item in that slot), then the plan goes on with the next step. When the
// next step costs more than the cash left, it waits for more cash instead of buying something further
// down. It runs again whenever the cash changes (pickups, wave bonus, a refund), at each wave start,
// after a lost wave, when the map switches the station to another list, and the next second after
// a batch that hit its limit. More cash also retries what TF2 turned down (a refund frees a cap).
//
// The station's list is the one TF2 uses now: its stock list, or a custom list such as the Machine
// Attacks lists (scripts/ma_pu) that episodes 7 and 8 switch to. A plan step the list does not have
// is skipped, so the plans name the stock upgrades and, after them, the Machine Attacks class
// upgrades. Buys go through TF2's own upgrade command, as !upgrades does (upgrade-menu.sp), so TF2
// keeps the prices, the caps, the checkpoint of a lost wave and its own full refund on a class
// change. Manual buys stay as they are, only the player's own cash is spent, and bots never auto-buy.
//
// Plans: configs/titan-mvm-autoupgrade.txt (setup.sh installs it), one step per line,
// "<class> <slot> <upgrade attribute>", slot one of primary, secondary, melee, sapper, pda, watch or
// player. A server without that file uses the same plans built into autoupgrade-data.sp.
// Log lines (grep "autoupgrade:"); each buy or skip: autoupgrade-spend.sp.
//   autoupgrade: loaded titan-mvm <version>, mode=opt-in (default off), stored in setting mvmAutoUpgrade, else cookie titan_mvm_autoupgrade
//   autoupgrade: <steamid> turned it on|off with !autoupgrade (kept in setting|cookie|session)
//   autoupgrade: <steamid> had it on before #1327 (cookie titan_mvm_autoupgrade): turned on in !settings
//
// Each player gets one chat line about it when a mission starts (their first spawn on RED with that
// mission) and, while it is off, the first time they step into an upgrade station on the map.

#undef REQUIRE_EXTENSIONS
#include <clientprefs>
#define REQUIRE_EXTENSIONS

#include "autoupgrade-data.sp"
#include "autoupgrade-spend.sp"

#define AUTO_SETTING "mvmAutoUpgrade"
#define AUTO_WHERE "!settings > General"

static bool s_bAutoReady;
static Cookie s_hAutoCookie;
static int s_iAutoUser[MAXPLAYERS + 1];
static bool s_bAutoLocal[MAXPLAYERS + 1];
static bool s_bAutoChosen[MAXPLAYERS + 1];
static bool s_bAutoMoved[MAXPLAYERS + 1];
static int s_iAutoCash[MAXPLAYERS + 1];
static int s_iAutoClass[MAXPLAYERS + 1];
static bool s_bAutoStationHint[MAXPLAYERS + 1];
static char s_sAutoMissionHint[MAXPLAYERS + 1][64];

/** From UpgradeFiles_OnMapStart: registers once, reloads the plans, forgets the last map's list. */
void AutoUpgrade_OnMapStart()
{
	if (!s_bAutoReady)
	{
		s_bAutoReady = true;
		if (GetFeatureStatus(FeatureType_Native, "Cookie.Cookie") == FeatureStatus_Available)
		{
			// The choice while titan-api lacks the setting, and an "on" from before #1327.
			s_hAutoCookie = new Cookie("titan_mvm_autoupgrade", "MvM auto-upgrade while the setting mvmAutoUpgrade is not stored (1 on, 0 off)", CookieAccess_Private);
		}
		RegConsoleCmd("sm_autoupgrade", Command_AutoUpgrade, "Turn MvM auto-upgrade on or off: in an upgrade station it spends your cash on your class's upgrade plan");
		HookEventEx("mvm_begin_wave", AutoUpgrade_OnRetry, EventHookMode_PostNoCopy);
		HookEventEx("mvm_wave_failed", AutoUpgrade_OnRetry, EventHookMode_PostNoCopy);
		HookEventEx("upgrades_file_changed", AutoUpgrade_OnRetry);
		HookEventEx("player_spawn", AutoUpgrade_OnSpawn);
		HookEntityOutput("func_upgradestation", "OnStartTouch", AutoUpgrade_OnStationTouch);
		char commit[48];
		strcopy(commit, sizeof(commit), TITAN_COMMIT);
		LogMessage("autoupgrade: loaded titan-mvm %s%s%s, mode=opt-in (default off), stored in setting %s, else cookie titan_mvm_autoupgrade%s",
			TITAN_VERSION, commit[0] != '\0' ? " " : "", commit, AUTO_SETTING, s_hAutoCookie == null ? " (no clientprefs: this session)" : "");
	}
	AutoUpgrade_DataOnMapStart();
	AutoUpgrade_Retry();
	for (int client = 1; client <= MaxClients; client++)
	{
		s_bAutoStationHint[client] = false;
		s_sAutoMissionHint[client][0] = '\0';
	}
	CreateTimer(1.0, AutoUpgrade_Tick, _, TIMER_REPEAT | TIMER_FLAG_NO_MAPCHANGE);
}

/** The mission-start hint: a player's first spawn on RED with this mission (#1302). */
void AutoUpgrade_OnSpawn(Event event, const char[] name, bool dontBroadcast)
{
	int user = event.GetInt("userid");
	int client = GetClientOfUserId(user);
	if (client < 1 || IsFakeClient(client) || !Mvm_Playing())
	{
		return;
	}
	AutoUpgrade_Own(client);
	// A respawn (or a class or loadout change, which respawns) tries the plan again at once.
	s_iAutoCash[client] = -1;
	char popfile[64];
	Mvm_Popfile(popfile, sizeof(popfile));
	if (popfile[0] == '\0' || StrEqual(popfile, s_sAutoMissionHint[client], false))
	{
		return;
	}
	strcopy(s_sAutoMissionHint[client], sizeof(s_sAutoMissionHint[]), popfile);
	CreateTimer(3.0, AutoUpgrade_MissionHint, user, TIMER_FLAG_NO_MAPCHANGE);
}

Action AutoUpgrade_MissionHint(Handle timer, int user)
{
	int client = GetClientOfUserId(user);
	if (client < 1 || !IsClientInGame(client) || TF2_GetClientTeam(client) != TFTeam_Red)
	{
		return Plugin_Stop;
	}
	if (AutoUpgrade_IsOn(client))
	{
		Titan_PrintToChat(client, "Auto-upgrade is on: upgrade stations spend your cash on your class's upgrades. Turn it off with !autoupgrade.");
	}
	else
	{
		Titan_PrintToChat(client, "Tip: type !autoupgrade (or use %s) and upgrade stations buy your class's upgrades for you.", AUTO_WHERE);
	}
	return Plugin_Stop;
}

/** The station hint: the first time on the map a player with auto-upgrade off steps in (#1302). */
void AutoUpgrade_OnStationTouch(const char[] output, int caller, int activator, float delay)
{
	if (activator < 1 || activator > MaxClients || !IsClientInGame(activator) || IsFakeClient(activator))
	{
		return;
	}
	AutoUpgrade_Own(activator);
	if (s_bAutoStationHint[activator] || AutoUpgrade_IsOn(activator))
	{
		return;
	}
	s_bAutoStationHint[activator] = true;
	Titan_PrintToChat(activator, "Tip: auto-upgrade buys your class's upgrades here for you. Type !autoupgrade to turn it on.");
}

/** Wave start, lost wave, or the map switched the station's list (Machine Attacks). */
void AutoUpgrade_OnRetry(Event event, const char[] name, bool dontBroadcast)
{
	AutoUpgrade_Retry();
}

/** Every player is tried again, upgrades TF2 turned down included. */
static void AutoUpgrade_Retry()
{
	for (int client = 1; client <= MaxClients; client++)
	{
		s_iAutoCash[client] = -1;
		AutoUpgrade_Forget(client);
	}
}

public Action Command_AutoUpgrade(int client, int args)
{
	if (client == 0)
	{
		ReplyToCommand(client, "[titan-mvm] Players turn auto-upgrade on or off in game.");
		return Plugin_Handled;
	}
	AutoUpgrade_Own(client);
	bool on = !AutoUpgrade_IsOn(client);
	if (args > 0)
	{
		char arg[8];
		GetCmdArg(1, arg, sizeof(arg));
		on = StrEqual(arg, "on", false) || StrEqual(arg, "1");
	}
	AutoUpgrade_Set(client, on);
	return Plugin_Handled;
}

/**
 * Saves the choice where it lasts (the setting, else the cookie, else this session) and always
 * answers with the new state: a short line, so chat never drops or cuts it (#1327).
 */
static void AutoUpgrade_Set(int client, bool on)
{
	int value;
	char kept[8] = "session";
	if (AutoUpgrade_ApiValue(client, value))
	{
		TitanAPI_SetSetting(client, AUTO_SETTING, on ? 1 : 0);
		strcopy(kept, sizeof(kept), "setting");
	}
	else if (s_hAutoCookie != null && AreClientCookiesCached(client))
	{
		// Not sent to titan-api: an API without the key would drop it with the rest of the patch.
		s_hAutoCookie.Set(client, on ? "1" : "0");
		strcopy(kept, sizeof(kept), "cookie");
	}
	s_bAutoLocal[client] = on;
	s_bAutoChosen[client] = true;
	s_iAutoCash[client] = -1;
	AutoUpgrade_Forget(client);
	char steamid[32];
	if (!GetClientAuthId(client, AuthId_Steam3, steamid, sizeof(steamid)))
	{
		strcopy(steamid, sizeof(steamid), "[U:1:?]");
	}
	LogMessage("autoupgrade: %s turned it %s with !autoupgrade (kept in %s)", steamid, on ? "on" : "off", kept);
	if (on)
	{
		Titan_PrintToChat(client, "Auto-upgrade is on: upgrade stations buy your class's upgrades for you. Type !autoupgrade again to turn it off.");
	}
	else
	{
		Titan_PrintToChat(client, "Auto-upgrade is off: you buy your own upgrades. Type !autoupgrade to turn it on again.");
	}
}

/** Resets a client's state when the slot changed hands. */
static void AutoUpgrade_Own(int client)
{
	int user = GetClientUserId(client);
	if (s_iAutoUser[client] == user)
	{
		return;
	}
	s_iAutoUser[client] = user;
	s_bAutoLocal[client] = false;
	s_bAutoChosen[client] = false;
	s_bAutoMoved[client] = false;
	s_iAutoCash[client] = -1;
	s_iAutoClass[client] = 0;
	s_bAutoStationHint[client] = false;
	s_sAutoMissionHint[client][0] = '\0';
	AutoUpgrade_Forget(client);
}

/** The setting when titan-api has the player and its settings have the key; false otherwise. */
static bool AutoUpgrade_ApiValue(int client, int &value)
{
	if (!g_bApi || !TitanAPI_IsPlayerLoaded(client))
	{
		return false;
	}
	AutoUpgrade_Move(client);
	return TitanAPI_GetSetting(client, AUTO_SETTING, value);
}

/**
 * The player's choice: the setting when titan-api has it, else the switch from this session, else
 * the cookie. Off when they never chose.
 */
static bool AutoUpgrade_IsOn(int client)
{
	int value;
	if (AutoUpgrade_ApiValue(client, value))
	{
		return value != 0;
	}
	if (s_bAutoChosen[client])
	{
		return s_bAutoLocal[client];
	}
	if (s_hAutoCookie != null && AreClientCookiesCached(client))
	{
		char saved[4];
		s_hAutoCookie.Get(client, saved, sizeof(saved));
		return saved[0] == '1';
	}
	return false;
}

/**
 * Once per player, when titan-api's settings have the key: an "on" kept in the cookie (before
 * #1327, or while the API lacked the key) becomes the setting, and the cookie is cleared.
 */
static void AutoUpgrade_Move(int client)
{
	int value;
	if (s_bAutoMoved[client] || s_hAutoCookie == null || !AreClientCookiesCached(client)
		|| !TitanAPI_GetSetting(client, AUTO_SETTING, value))
	{
		return;
	}
	s_bAutoMoved[client] = true;
	char old[4];
	s_hAutoCookie.Get(client, old, sizeof(old));
	if (old[0] == '\0')
	{
		return;
	}
	s_hAutoCookie.Set(client, "");
	if (old[0] == '1' && value == 0)
	{
		TitanAPI_SetSetting(client, AUTO_SETTING, 1);
		LogMessage("autoupgrade: %L had it on before #1327 (cookie titan_mvm_autoupgrade): turned on in !settings", client);
	}
}

Action AutoUpgrade_Tick(Handle timer)
{
	bool checked = false;
	for (int client = 1; client <= MaxClients; client++)
	{
		if (!IsClientInGame(client) || IsFakeClient(client))
		{
			continue;
		}
		AutoUpgrade_Own(client);
		if (!AutoUpgrade_IsOn(client))
		{
			// Turned on again later (!settings, the website): try at once, not at the next cash change.
			s_iAutoCash[client] = -1;
			continue;
		}
		if (!IsPlayerAlive(client) || TF2_GetClientTeam(client) != TFTeam_Red || !GetEntProp(client, Prop_Send, "m_bInUpgradeZone"))
		{
			continue;
		}
		if (!checked)
		{
			if (!Mvm_Playing())
			{
				return Plugin_Continue;
			}
			checked = true;
		}
		int class = view_as<int>(TF2_GetPlayerClass(client));
		if (class != s_iAutoClass[client])
		{
			s_iAutoClass[client] = class;
			s_iAutoCash[client] = -1;
			AutoUpgrade_Forget(client);
		}
		int cash = AutoUpgrade_Cash(client);
		if (cash == s_iAutoCash[client])
		{
			continue;
		}
		if (s_iAutoCash[client] != -1 && cash > s_iAutoCash[client])
		{
			AutoUpgrade_ForgetRefused(client);
		}
		bool more = AutoUpgrade_Spend(client, class);
		// A batch that hit its limit goes on next second, not only at the next cash change.
		s_iAutoCash[client] = more ? -1 : AutoUpgrade_Cash(client);
	}
	return Plugin_Continue;
}
