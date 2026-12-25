// titan-mvm: how long each player was AFK in a wave (#1985). `mvm.wave` has it with the seconds they
// were alive in the fight; the website decides what counts (MVM_AFK in the game contract: AFK for more
// than half of a wave or run, it does not count for them) and its answer names them.
//
// titan-economy asks here before it pays the plain XP of a wave or mission (TitanMvm_NoXpFor). The
// answer comes from the seconds counted so far, so it does not matter which plugin hears of the end
// of the wave first, and it is the answer the website gives: the same seconds and the same share.
//
// AFK starts at the last input, once there was none for WAVE_AFK_AFTER seconds. Input is a key that
// goes down or up, the view that moves, a Medic who holds the beam, and buying upgrades. The time a
// bot plays for a player (#1417) and the time after !afk are AFK at once. Breaks, dead time and the
// first seconds after joining do not count.
//
// Log lines (grep "afk:"):
//   afk: <SteamID64> was away <n> of <n> s of wave <n>
//   afk: wave <n>|the mission does not count for <SteamID64>, away <n> of <n> s

#include "wave-afk-pure.sp"

static WaveAway s_WaveAway[MAXPLAYERS + 1];
static int s_iAwayButtons[MAXPLAYERS + 1];
static float s_fAwayView[MAXPLAYERS + 1][3];
static bool s_bAwayAlive[MAXPLAYERS + 1]; // a second ago: a spawn turns the view by itself

static StringMap s_AwayRun;                 // SteamID64 -> { AFK, alive }: the seconds of the run's waves so far
static bool s_bAwayInRun[MAXPLAYERS + 1];   // the ones of this wave are in it
static bool s_bAwayLost;                    // the robots won: the fight of this wave is over

/** From RatingTimes_CreateNative (AskPluginLoad2). */
void WaveAfk_CreateNative()
{
	CreateNative("TitanMvm_NoXpFor", Native_NoXpFor);
}

void WaveAfk_Init()
{
	s_AwayRun = new StringMap();
	CreateTimer(1.0, Timer_WaveAfk, _, TIMER_REPEAT);
	HookEvent("teamplay_round_win", WaveAfk_OnRoundWin);
}

/** A lost wave is paid now, some seconds before `mvm_wave_failed`: these count for neither. */
public void WaveAfk_OnRoundWin(Event event, const char[] name, bool dontBroadcast)
{
	if (event.GetInt("team") == view_as<int>(TFTeam_Blue))
	{
		s_bAwayLost = true;
	}
}

void WaveAfk_Forget(int client)
{
	WaveAway fresh;
	s_WaveAway[client] = fresh;
	s_iAwayButtons[client] = 0;
	s_bAwayAlive[client] = false;
	s_bAwayInRun[client] = false;
}

/** `newRun`: the waves before it are of another run. */
void WaveAfk_OnWaveStart(bool newRun)
{
	if (newRun)
	{
		s_AwayRun.Clear();
	}
	s_bAwayLost = false;
	for (int client = 1; client <= MaxClients; client++)
	{
		s_WaveAway[client].NewWave();
		s_bAwayInRun[client] = false;
	}
}

/** They did something the keys do not show, such as buying upgrades. */
void WaveAfk_Touch(int client)
{
	TitanAfk_Touch(client);
	s_WaveAway[client].Input();
}

public Action Timer_WaveAfk(Handle timer)
{
	if (!Mvm_Playing())
	{
		return Plugin_Continue;
	}
	for (int client = 1; client <= MaxClients; client++)
	{
		if (Mvm_IsHuman(client) && GetClientTeam(client) == view_as<int>(TFTeam_Red))
		{
			bool alive = IsPlayerAlive(client);
			bool input = WaveAfk_Input(client, alive);
			bool away = WaveAfk_Away(client);
			s_WaveAway[client].Second(alive && g_bWaveActive && !s_bAwayLost, input, away);
		}
	}
	return Plugin_Continue;
}

/** The bot plays for them, or they said it themselves. */
static bool WaveAfk_Away(int client)
{
	return TitanAutoplay_Is(client) || TitanAfk_ManualFor(client) >= 0.0;
}

/** Did they do anything since a second ago? */
static bool WaveAfk_Input(int client, bool alive)
{
	int buttons = GetClientButtons(client);
	float view[3];
	GetClientEyeAngles(client, view);
	bool input = buttons != s_iAwayButtons[client];
	if (alive && s_bAwayAlive[client])
	{
		input = input || view[0] != s_fAwayView[client][0] || view[1] != s_fAwayView[client][1]
			|| ((buttons & IN_ATTACK) != 0 && TF2_GetPlayerClass(client) == TFClass_Medic);
	}
	s_iAwayButtons[client] = buttons;
	s_fAwayView[client] = view;
	s_bAwayAlive[client] = alive;
	return input;
}

/** The seconds of the run's waves that are over, lost tries too, as the website adds them up. */
static void WaveAfk_Run(const char[] steamId, int seconds[2])
{
	if (!s_AwayRun.GetArray(steamId, seconds, sizeof(seconds)))
	{
		seconds[0] = 0;
		seconds[1] = 0;
	}
}

/**
 * bool TitanMvm_NoXpFor(int client, bool mission, int &afk, int &alive): AFK for more than half of
 * the wave that ends or just ended, or of the whole mission. The seconds are for the log.
 */
public any Native_NoXpFor(Handle plugin, int numParams)
{
	int client = GetNativeCell(1);
	if (client < 1 || client > MaxClients)
	{
		return false;
	}
	int afk = s_WaveAway[client].afk;
	int alive = s_WaveAway[client].alive;
	char steamId[24];
	if (GetNativeCell(2) && g_bApi && TitanAPI_GetSteamId64(client, steamId, sizeof(steamId)))
	{
		int run[2];
		WaveAfk_Run(steamId, run);
		afk = s_bAwayInRun[client] ? run[0] : run[0] + afk;
		alive = s_bAwayInRun[client] ? run[1] : run[1] + alive;
	}
	SetNativeCellRef(3, afk);
	SetNativeCellRef(4, alive);
	return WaveAway_TooLong(afk, alive);
}

/** Puts the player's seconds of the wave in their row of `mvm.wave`, and adds them to the run's. */
void WaveAfk_AddTo(JSONObject row, int client, const char[] steamId, int wave)
{
	int afk = s_WaveAway[client].afk;
	int alive = s_WaveAway[client].alive;
	row.SetInt("afkSec", afk);
	row.SetInt("aliveSec", alive);
	int run[2];
	WaveAfk_Run(steamId, run);
	run[0] += afk;
	run[1] += alive;
	s_AwayRun.SetArray(steamId, run, sizeof(run));
	s_bAwayInRun[client] = true;
	if (afk > 0)
	{
		LogMessage("afk: %s was away %d of %d s of wave %d", steamId, afk, alive, wave);
	}
}

/** From Times_OnAnswer: the players the wave (0: the mission) does not count for read why. */
void WaveAfk_Tell(JSONObject result, int wave, bool late)
{
	if (!result.HasKey("afk"))
	{
		return; // a website from before it
	}
	char what[16], steamId[24], away[TIMES_LEN], total[TIMES_LEN];
	if (wave > 0)
	{
		FormatEx(what, sizeof(what), "wave %d", wave);
	}
	else
	{
		strcopy(what, sizeof(what), "the mission");
	}
	JSONArray rows = view_as<JSONArray>(result.Get("afk"));
	for (int i = 0; i < rows.Length; i++)
	{
		JSONObject row = view_as<JSONObject>(rows.Get(i));
		row.GetString("steamId", steamId, sizeof(steamId));
		int afk = row.GetInt("afkSec");
		int alive = row.GetInt("aliveSec");
		delete row;
		LogMessage("afk: %s does not count for %s, away %d of %d s", what, steamId, afk, alive);
		int client = late ? 0 : Rating_ClientOf(steamId);
		if (client > 0)
		{
			Times_Clock(afk, away, sizeof(away));
			Times_Clock(alive, total, sizeof(total));
			Titan_PrintToChat(client, "You were AFK for %s of %s, so %s gives you no XP, stars, records or rewards.", away, total, what);
		}
	}
	delete rows;
}
