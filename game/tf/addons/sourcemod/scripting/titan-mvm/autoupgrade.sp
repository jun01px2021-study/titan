// titan-mvm: optional auto-upgrade (titantf/titan#817, #1327).
//
//   sm_autoupgrade   players: turns auto-upgrade on or off (the same switch as !settings > General)
//
// The choice is the account setting mvmAutoUpgrade (packages/contracts/src/player-settings.ts,
// !settings > General and the website), read through titan-api. It is on for everyone: only an
// explicit off, the player's own choice, keeps it off (#1327).
// What counts as an explicit off:
//   setting   a stored value with a write time. titan-api's server answers "on" for a value without
//             one, which only an older release's database default can have written.
//   cookie    "0" in the clientprefs cookie titan_mvm_autoupgrade. Only !autoupgrade ever writes it.
//   session   !autoupgrade typed since the player joined.
// They are read in that order: the setting while titan-api's settings have the key, else this
// session, else the cookie, else on. While the setting or the cookie of a player who just joined is
// still loading, nothing is bought for up to AUTO_LOAD_WAIT seconds, so an off is never missed.
// The first time a player is seen with the key in titan-api's settings, a cookie "0" turns the
// setting off (once) and the cookie is cleared, so a later "on" in !settings stays on.
//
// While a player who has it on stands in an upgrade station, alive on RED, their cash goes to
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
//   autoupgrade: loaded titan-mvm <version>, mode=opt-out (default on, only an explicit off keeps it off), stored in setting mvmAutoUpgrade, else cookie titan_mvm_autoupgrade
//   autoupgrade: <steamid> turned it on|off with !autoupgrade (kept in setting|cookie|session)
//   autoupgrade: <player> had it off|on in game: turned off|on in !settings too
//
// Each player who has it on gets one chat line about it when a mission starts (their first spawn on
// RED with that mission). Who turned it off is left alone.

#undef REQUIRE_EXTENSIONS
#include <clientprefs>
#define REQUIRE_EXTENSIONS

#include "autoupgrade-data.sp"
#include "autoupgrade-spend.sp"

#define AUTO_SETTING "mvmAutoUpgrade"
#define AUTO_LOAD_WAIT 20.0

enum AutoChoice
{
	AutoChoice_Off = 0,
	AutoChoice_On,
	AutoChoice_Loading
}

static bool s_bAutoReady;
static Cookie s_hAutoCookie;
static int s_iAutoUser[MAXPLAYERS + 1];
static bool s_bAutoLocal[MAXPLAYERS + 1];
static bool s_bAutoChosen[MAXPLAYERS + 1];
static bool s_bAutoMoved[MAXPLAYERS + 1];
static bool s_bAutoPending[MAXPLAYERS + 1];
static int s_iAutoCash[MAXPLAYERS + 1];
static int s_iAutoClass[MAXPLAYERS + 1];
static float s_fAutoSeen[MAXPLAYERS + 1];
static char s_sAutoMissionHint[MAXPLAYERS + 1][64];

/** From UpgradeFiles_OnMapStart: registers once, reloads the plans, forgets the last map's list. */
void AutoUpgrade_OnMapStart()
{
	if (!s_bAutoReady)
	{
		s_bAutoReady = true;
		if (GetFeatureStatus(FeatureType_Native, "Cookie.Cookie") == FeatureStatus_Available)
		{
			// The choice while titan-api lacks the setting.
			s_hAutoCookie = new Cookie("titan_mvm_autoupgrade", "MvM auto-upgrade while the setting mvmAutoUpgrade is not stored (1 on, 0 off)", CookieAccess_Private);
		}
		RegConsoleCmd("sm_autoupgrade", Command_AutoUpgrade, "Turn MvM auto-upgrade on or off: in an upgrade station it spends your cash on your class's upgrade plan");
		HookEventEx("mvm_begin_wave", AutoUpgrade_OnRetry, EventHookMode_PostNoCopy);
		HookEventEx("mvm_wave_failed", AutoUpgrade_OnRetry, EventHookMode_PostNoCopy);
		HookEventEx("upgrades_file_changed", AutoUpgrade_OnRetry);
		HookEventEx("player_spawn", AutoUpgrade_OnSpawn);
		char commit[48];
		strcopy(commit, sizeof(commit), TITAN_COMMIT);
		LogMessage("autoupgrade: loaded titan-mvm %s%s%s, mode=opt-out (default on, only an explicit off keeps it off), stored in setting %s, else cookie titan_mvm_autoupgrade%s",
			TITAN_VERSION, commit[0] != '\0' ? " " : "", commit, AUTO_SETTING, s_hAutoCookie == null ? " (no clientprefs: this session)" : "");
	}
	AutoUpgrade_DataOnMapStart();
	AutoUpgrade_Retry();
	for (int client = 1; client <= MaxClients; client++)
	{
		s_fAutoSeen[client] = 0.0;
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
	if (AutoUpgrade_Choice(client) == AutoChoice_On)
	{
		Titan_PrintToChat(client, "Auto-upgrade is on: your cash buys your class's upgrades. Type !autoupgrade to turn it off.");
	}
	return Plugin_Stop;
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
	bool on = AutoUpgrade_Choice(client) == AutoChoice_Off;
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
	// Typed before titan-api had the setting: it goes there as soon as it does.
	s_bAutoPending[client] = !StrEqual(kept, "setting");
	if (s_bAutoPending[client])
	{
		s_bAutoMoved[client] = false;
	}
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
		Titan_PrintToChat(client, "Auto-upgrade is on: your cash buys your class's upgrades for you. Type !autoupgrade again to turn it off.");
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
	s_bAutoPending[client] = false;
	s_fAutoSeen[client] = 0.0;
	s_iAutoCash[client] = -1;
	s_iAutoClass[client] = 0;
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
 * the cookie. On when they never chose; Loading while a stored off may still be on its way.
 */
static AutoChoice AutoUpgrade_Choice(int client)
{
	int value;
	if (AutoUpgrade_ApiValue(client, value))
	{
		return value != 0 ? AutoChoice_On : AutoChoice_Off;
	}
	if (s_bAutoChosen[client])
	{
		return s_bAutoLocal[client] ? AutoChoice_On : AutoChoice_Off;
	}
	bool cookies = s_hAutoCookie != null && AreClientCookiesCached(client);
	if (cookies)
	{
		char saved[4];
		s_hAutoCookie.Get(client, saved, sizeof(saved));
		if (saved[0] == '0')
		{
			return AutoChoice_Off;
		}
	}
	if ((g_bApi && !TitanAPI_IsPlayerLoaded(client)) || (s_hAutoCookie != null && !cookies))
	{
		if (s_fAutoSeen[client] == 0.0)
		{
			s_fAutoSeen[client] = GetEngineTime();
		}
		if (GetEngineTime() - s_fAutoSeen[client] < AUTO_LOAD_WAIT)
		{
			return AutoChoice_Loading;
		}
	}
	return AutoChoice_On;
}

/**
 * Once per player, when titan-api's settings have the key: a choice typed this session before that,
 * or an off kept in the cookie, becomes the setting, and the cookie is cleared. A cookie "1" is only
 * cleared: on is the default, and a stored off is the player's newer choice.
 */
static void AutoUpgrade_Move(int client)
{
	int value;
	if (s_bAutoMoved[client] || (s_hAutoCookie != null && !AreClientCookiesCached(client))
		|| !TitanAPI_GetSetting(client, AUTO_SETTING, value))
	{
		return;
	}
	s_bAutoMoved[client] = true;
	bool off = value == 0;
	if (s_hAutoCookie != null)
	{
		char old[4];
		s_hAutoCookie.Get(client, old, sizeof(old));
		if (old[0] == '0')
		{
			off = true;
		}
		if (old[0] != '\0')
		{
			s_hAutoCookie.Set(client, "");
		}
	}
	if (s_bAutoPending[client])
	{
		off = !s_bAutoLocal[client];
		s_bAutoPending[client] = false;
	}
	if (off != (value == 0))
	{
		TitanAPI_SetSetting(client, AUTO_SETTING, off ? 0 : 1);
		LogMessage("autoupgrade: %L had it %s in game: turned %s in !settings too", client, off ? "off" : "on", off ? "off" : "on");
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
		if (AutoUpgrade_Choice(client) != AutoChoice_On)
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
