// titan-mvm: the Overcharge Storm (#883, from Renown's surges.inc, AGPL-3.0, without its
// network-wide schedule from the Renown API). While a Storm is on, 3x as many robots spawn
// charged (at most 60%), more of them Australium and Cursed (70 / 22 / 8), and their kill XP
// is half again. It starts as a random wave event (titan_mvm_storm_chance at a wave start from
// wave 2, until the wave ends) or by an admin with sm_overchargestorm, for a time.

#define STORM_SOUND "misc/halloween/spell_lightning_ball_impact.wav"
#define STORM_FROM_WAVE 2

ConVar g_cvStorm;
ConVar g_cvStormChance;
ConVar g_cvStormSeconds;

static bool g_bStormOn;
static float g_fStormEndsAt;   // game time; 0 until the wave ends

void Storm_Init()
{
	g_cvStorm = CreateConVar("titan_mvm_storm", "1", "Overcharge Storm (#883): a random wave with 3x the charged robots and 1.5x their kill XP (0 off; sm_overchargestorm still starts one)", _, true, 0.0, true, 1.0);
	g_cvStormChance = CreateConVar("titan_mvm_storm_chance", "10", "Percent chance that a wave from wave 2 on is an Overcharge Storm", _, true, 0.0, true, 100.0);
	g_cvStormSeconds = CreateConVar("titan_mvm_storm_seconds", "300", "Seconds an Overcharge Storm started by sm_overchargestorm lasts when no time is given", _, true, 30.0, true, 3600.0);
	HookEvent("mvm_begin_wave", Event_StormWaveStart);
	HookEvent("mvm_wave_complete", Event_StormWaveEnd);
	HookEvent("mvm_wave_failed", Event_StormWaveEnd);
	HookEvent("mvm_mission_complete", Event_StormWaveEnd);
	RegAdminCmd("sm_overchargestorm", Command_OverchargeStorm, ADMFLAG_CHEATS, "sm_overchargestorm [seconds]: start an Overcharge Storm on this MvM map (3x charged robots, 1.5x their XP); 0 or off ends it");
}

void Storm_OnMapStart()
{
	PrecacheSound(STORM_SOUND, true);
	g_bStormOn = false;
	g_fStormEndsAt = 0.0;
}

void Storm_OnMapEnd()
{
	g_bStormOn = false;
	g_fStormEndsAt = 0.0;
}

/** A Storm is on; charged robots need titan_mvm_charge, so it does nothing without it. */
bool Storm_Active()
{
	return g_bStormOn && (g_fStormEndsAt <= 0.0 || GetGameTime() < g_fStormEndsAt);
}

/** Every second from charge.sp: a timed Storm ends on time. */
void Storm_Tick(float now)
{
	if (g_bStormOn && g_fStormEndsAt > 0.0 && now >= g_fStormEndsAt)
	{
		Storm_End();
	}
}

public void Event_StormWaveStart(Event event, const char[] name, bool dontBroadcast)
{
	// wave_index counts from 0.
	if (g_bStormOn || !g_cvStorm.BoolValue || !Charge_Active() || event.GetInt("wave_index") + 1 < STORM_FROM_WAVE)
	{
		return;
	}
	if (GetRandomInt(1, 100) <= g_cvStormChance.IntValue)
	{
		Storm_Start(0);
	}
}

public void Event_StormWaveEnd(Event event, const char[] name, bool dontBroadcast)
{
	// Only the wave's own Storm ends with it; an admin's runs its time.
	if (g_bStormOn && g_fStormEndsAt <= 0.0)
	{
		Storm_End();
	}
}

/** Starts a Storm for `seconds`, or until the wave ends (0). */
static void Storm_Start(int seconds)
{
	g_bStormOn = true;
	g_fStormEndsAt = seconds > 0 ? GetGameTime() + float(seconds) : 0.0;
	EmitSoundToAll(STORM_SOUND);
	PrintCenterTextAll("Overcharge Storm");
	if (seconds > 0)
	{
		int minutes = (seconds + 59) / 60;
		Titan_PrintPlainAll("%sOvercharge Storm%s for %d min: 3x charged robots, 1.5x their XP.", TITAN_COLOR_GOLD, TITAN_COLOR_DEFAULT, minutes);
	}
	else
	{
		Titan_PrintPlainAll("%sOvercharge Storm%s this wave: 3x charged robots, 1.5x their XP.", TITAN_COLOR_GOLD, TITAN_COLOR_DEFAULT);
	}
}

static void Storm_End()
{
	g_bStormOn = false;
	g_fStormEndsAt = 0.0;
	Titan_PrintPlainAll("The %sOvercharge Storm%s is over.", TITAN_COLOR_GOLD, TITAN_COLOR_DEFAULT);
}

public Action Command_OverchargeStorm(int client, int args)
{
	int seconds = g_cvStormSeconds.IntValue;
	if (args >= 1)
	{
		char arg[16];
		GetCmdArg(1, arg, sizeof(arg));
		seconds = StrEqual(arg, "off", false) ? 0 : StringToInt(arg);
		if (seconds < 0 || seconds > 3600)
		{
			Storm_Reply(client, "Usage: sm_overchargestorm [seconds, 1 to 3600], or 0 or off to end it.");
			return Plugin_Handled;
		}
	}
	if (seconds == 0)
	{
		if (!g_bStormOn)
		{
			Storm_Reply(client, "No Overcharge Storm is on.");
			return Plugin_Handled;
		}
		LogAction(client, -1, "\"%L\" ended the Overcharge Storm", client);
		Storm_End();
		return Plugin_Handled;
	}
	if (!Charge_Active())
	{
		Storm_Reply(client, "Charged robots are off here (titan_mvm_charge, mvm_ maps only).");
		return Plugin_Handled;
	}
	LogAction(client, -1, "\"%L\" started an Overcharge Storm for %d s", client, seconds);
	Storm_Start(seconds);
	return Plugin_Handled;
}

static void Storm_Reply(int client, const char[] text)
{
	if (client > 0 && IsClientInGame(client))
	{
		Titan_PrintToChat(client, "%s", text);
	}
	else
	{
		ReplyToCommand(client, "%s", text);
	}
}
