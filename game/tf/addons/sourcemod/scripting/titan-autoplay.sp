// titan-autoplay — a server-side bot plays for AFK players (titantf/titan#1417).
//
// When a player goes AFK (titan-players: idlesystem or !afk) the server fills
// in their keys: it walks to the objective over the map's own nav mesh, fights
// what it sees and does the basics of the class. The first key, mouse move or
// chat line of the player gives control back in the same tick.
//
// Server side only. The player stays AFK for everything else: name tag, votes,
// Medics. While the bot plays nothing counts (titan-api drops it, see
// include/titan/autoplay.inc).
//
// Modules (titan-autoplay/*.sp): nav (routes), sense (enemies, pickups), goal
// (objective), class (weapons, heal, build, disguise), drive (keys of a tick),
// trial (measuring run with bots on an empty server).
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>
#include <sdktools>
#include <sdkhooks>
#include <tf2>
#include <tf2_stocks>
#include <profiler>
#include <titan/version>
#include <titan/common/chat>
#include <titan/common/entity>
#undef REQUIRE_PLUGIN
#include <titan/chat>
#include <titan/modes>
#include <titan/afk>
#include <titan/autoplay>
#define REQUIRE_PLUGIN

/** After going AFK the player keeps control this long: keys of `!afk` are still going up. */
#define AUTOPLAY_WAIT 3.0
/** Mouse counts moved within a second that mean somebody is there. */
#define AUTOPLAY_MOUSE 12
#define AUTOPLAY_KEYS (IN_FORWARD | IN_BACK | IN_MOVELEFT | IN_MOVERIGHT | IN_JUMP | IN_DUCK | IN_ATTACK | IN_ATTACK2 | IN_ATTACK3 | IN_RELOAD | IN_USE)

ConVar g_cvEnabled;
ConVar g_cvModes;

bool g_bPlaying[MAXPLAYERS + 1];
static float s_flAwayAt[MAXPLAYERS + 1];   // game time the player went AFK, 0 = here
static float s_flPlaySince[MAXPLAYERS + 1];
static int s_iHeld[MAXPLAYERS + 1];        // real keys that were down when the bot took over
static int s_iMouse[MAXPLAYERS + 1];
static float s_flMouseAt[MAXPLAYERS + 1];
static bool s_bModeOn;
static char s_sMode[64];
static GlobalForward s_hFwdStart;
static GlobalForward s_hFwdStop;
static Profiler s_hCost;

#include "titan-autoplay/nav.sp"
#include "titan-autoplay/sense.sp"
#include "titan-autoplay/goal.sp"
#include "titan-autoplay/class.sp"
#include "titan-autoplay/drive.sp"
#include "titan-autoplay/trial.sp"

public Plugin myinfo =
{
	name = "Titan Autoplay",
	author = "Titan",
	description = "A server-side bot plays for AFK players until they are back",
	version = TITAN_VERSION,
	url = "https://titan.tf"
};

public APLRes AskPluginLoad2(Handle myself, bool late, char[] error, int errMax)
{
	CreateNative("Titan_IsAutoplaying", Native_IsAutoplaying);
	s_hFwdStart = new GlobalForward("Titan_OnAutoplayStart", ET_Ignore, Param_Cell);
	s_hFwdStop = new GlobalForward("Titan_OnAutoplayStop", ET_Ignore, Param_Cell);
	RegPluginLibrary("titan-autoplay");
	return APLRes_Success;
}

public any Native_IsAutoplaying(Handle plugin, int numParams)
{
	int client = GetNativeCell(1);
	return client > 0 && client <= MaxClients && g_bPlaying[client];
}

public void OnPluginStart()
{
	g_cvEnabled = CreateConVar("titan_autoplay_enabled", "0",
		"A bot plays for AFK players (#1417): 0 off, 1 on", _, true, 0.0, true, 1.0);
	g_cvModes = CreateConVar("titan_autoplay_modes_off", "",
		"Game modes without autoplay, by id with commas between them (jump,mge)");
	s_hCost = new Profiler();
	Nav_Init();
	Trial_Init();
	CreateTimer(1.0, Timer_Watch, _, TIMER_REPEAT);
	for (int i = 1; i <= MaxClients; i++)
	{
		if (IsClientInGame(i))
		{
			OnClientPutInServer(i);
		}
	}
}

public void OnPluginEnd()
{
	for (int i = 1; i <= MaxClients; i++)
	{
		Autoplay_Stop(i, "plugin ends");
	}
	Trial_Restore();
	Nav_Cleanup();
}

public void OnMapStart()
{
	Nav_OnMapStart();
	Goal_OnMapStart();
	Trial_OnMapStart();
}

public void OnConfigsExecuted()
{
	Autoplay_ReadMode();
	LogMessage("autoplay ready: mode=%s on=%d mvm=%d nav areas=%d (#1417)", s_sMode[0] != '\0' ? s_sMode : "none", s_bModeOn, Goal_IsMvM(), Nav_Areas());
}

public void OnMapEnd()
{
	for (int i = 1; i <= MaxClients; i++)
	{
		Autoplay_Stop(i, "map ends");
	}
}

public void OnClientPutInServer(int client)
{
	g_bPlaying[client] = false;
	s_flAwayAt[client] = 0.0;
}

public void OnClientDisconnect(int client)
{
	Autoplay_Stop(client, "left");
	s_flAwayAt[client] = 0.0;
}

public void TitanMode_OnChanged(const char[] id, const char[] gamemode)
{
	Autoplay_ReadMode();
	// titan-modes knows the mode a moment after the map's configs.
	LogMessage("autoplay mode=%s on=%d", s_sMode[0] != '\0' ? s_sMode : "none", s_bModeOn);
}

/** Autoplay plays the modes it has a behaviour for, minus titan_autoplay_modes_off. */
static void Autoplay_ReadMode()
{
	s_sMode[0] = '\0';
	if (GetFeatureStatus(FeatureType_Native, "TitanMode_GetId") == FeatureStatus_Available)
	{
		TitanMode_GetId(s_sMode, sizeof(s_sMode));
	}
	s_bModeOn = s_sMode[0] == '\0' || StrEqual(s_sMode, "mvm") || StrEqual(s_sMode, "x1000");
	char off[512], ids[48][32];
	g_cvModes.GetString(off, sizeof(off));
	int count = ExplodeString(off, ",", ids, sizeof(ids), sizeof(ids[]));
	for (int i = 0; i < count; i++)
	{
		TrimString(ids[i]);
		if (ids[i][0] != '\0' && StrEqual(ids[i], s_sMode))
		{
			s_bModeOn = false;
		}
	}
}

public void Titan_OnClientAfk(int client)
{
	s_flAwayAt[client] = GetGameTime();
}

public void Titan_OnClientBack(int client)
{
	s_flAwayAt[client] = 0.0;
	Autoplay_Stop(client, "back");
}

/** Once a second: who starts, and who may not play on. */
public Action Timer_Watch(Handle timer)
{
	bool on = g_cvEnabled.BoolValue && s_bModeOn;
	for (int i = 1; i <= MaxClients; i++)
	{
		if (!IsClientInGame(i) || IsFakeClient(i))
		{
			continue;
		}
		bool may = on && GetClientTeam(i) > view_as<int>(TFTeam_Spectator) && TitanAfk_Is(i);
		if (g_bPlaying[i])
		{
			if (!may)
			{
				Autoplay_Stop(i, on ? "not AFK or no team" : "switched off");
			}
		}
		else if (may)
		{
			if (s_flAwayAt[i] == 0.0 || s_flAwayAt[i] > GetGameTime())
			{
				s_flAwayAt[i] = GetGameTime();
			}
			else if (GetGameTime() - s_flAwayAt[i] >= AUTOPLAY_WAIT && IsPlayerAlive(i))
			{
				Autoplay_Start(i);
			}
		}
	}
	return Plugin_Continue;
}

static void Autoplay_Start(int client)
{
	Drive_Reset(client);
	g_bPlaying[client] = true;
	s_flPlaySince[client] = GetGameTime();
	s_iHeld[client] = GetClientButtons(client);
	s_iMouse[client] = 0;
	SetEntProp(client, Prop_Data, "m_takedamage", 2, 1); // no AFK spawn protection in a fight
	LogMessage("autoplay takeover %L class=%d mode=%s", client, view_as<int>(TF2_GetPlayerClass(client)), s_sMode[0] != '\0' ? s_sMode : "none");
	Titan_PrintToChat(client, "You are AFK, so a bot plays for you. Press any key to take over.");
	Call_StartForward(s_hFwdStart);
	Call_PushCell(client);
	Call_Finish();
}

static void Autoplay_Stop(int client, const char[] why)
{
	if (!g_bPlaying[client])
	{
		return;
	}
	g_bPlaying[client] = false;
	LogMessage("autoplay hand-back %L after %.0fs: %s", client, GetGameTime() - s_flPlaySince[client], why);
	Call_StartForward(s_hFwdStop);
	Call_PushCell(client);
	Call_Finish();
}

/** The player did something: control back now, and no longer AFK. */
static void Autoplay_Back(int client, const char[] why)
{
	s_flAwayAt[client] = 0.0;
	Autoplay_Stop(client, why);
	Titan_PrintToChat(client, "Welcome back! You have control again.");
	TitanAfk_Touch(client);
}

public Action OnClientSayCommand(int client, const char[] command, const char[] sArgs)
{
	// `!afk` itself is answered by titan-players.
	if (client > 0 && g_bPlaying[client] && StrContains(sArgs, "afk", false) != 1)
	{
		Autoplay_Back(client, "chat");
	}
	return Plugin_Continue;
}

/** The keys as they came from the player, before any plugin touched them. */
public void OnPlayerRunCmdPre(int client, int buttons, int impulse, const float vel[3], const float angles[3],
	int weapon, int subtype, int cmdnum, int tickcount, int seed, const int mouse[2])
{
	if (!g_bPlaying[client] || IsFakeClient(client))
	{
		return;
	}
	s_iHeld[client] &= buttons;
	if ((buttons & AUTOPLAY_KEYS & ~s_iHeld[client]) != 0)
	{
		Autoplay_Back(client, "key");
		return;
	}
	if (weapon != 0)
	{
		Autoplay_Back(client, "weapon");
		return;
	}
	float now = GetGameTime();
	if (now - s_flMouseAt[client] > 1.0)
	{
		s_flMouseAt[client] = now;
		s_iMouse[client] = 0;
	}
	s_iMouse[client] += (mouse[0] < 0 ? -mouse[0] : mouse[0]) + (mouse[1] < 0 ? -mouse[1] : mouse[1]);
	if (s_iMouse[client] >= AUTOPLAY_MOUSE)
	{
		Autoplay_Back(client, "mouse");
	}
}

public Action OnPlayerRunCmd(int client, int &buttons, int &impulse, float vel[3], float angles[3],
	int &weapon, int &subtype, int &cmdnum, int &tickcount, int &seed, int mouse[2])
{
	if ((!g_bPlaying[client] && !Trial_Drives(client)) || !IsPlayerAlive(client))
	{
		return Plugin_Continue;
	}
	s_hCost.Start();
	Drive_Tick(client, buttons, impulse, vel, angles, weapon, mouse);
	s_hCost.Stop();
	Trial_Cost(s_hCost.Time * 1000.0);
	return Plugin_Changed;
}

public void OnGameFrame()
{
	Trial_Frame();
}
