// titan-seasonal: game-mode glue (legacy titan/gamemode/{sf2,ff2,ma}.sp and the
// SF2 XP of titan/event.sp):
// - Slender Fortress: every page collected gives every RED human 20 base XP
//   (`xp:pageCollected`), escaping gives 50 (`xp:escaped`), through
//   titan-economy; the boss pack vote runs 5 min into the map. Law progress
//   `sf_finditem` / `sf_escape` is titan-law's own SF2 hook;
// - Freak Fortress 2: a bot boss is renamed after its boss at round start;
// - Machine Attacks: the premium upgrades HUD tip at every wave and the crash
//   warning on episodes 13+;
// - Orange (#344): on an Orange server (server type "Orange") or a cp_orange_
//   map, capturing every point does not win the round: each round sets the
//   control point master's and rounds' "restrict team from winning" to Both.
//   `titan_orange_no_cap_win 0` turns it off on a server (from the next round).
// The FF2 include does not compile on SourceMod 1.12, so its three natives are
// declared here (optional, library "freak_fortress_2").

#define SF2_PAGE_MILLI_XP   20000
#define SF2_ESCAPE_MILLI_XP 50000

#define CAP_WIN_RESTRICT_BOTH 1 // cpm_restrict_team_cap_win / cpr_restrict_team_cap_win: 0 Neither, 1 Both, 2 RED, 3 BLU

ConVar g_cvOrangeNoCapWin;

native bool FF2_IsFF2Enabled();
native int FF2_GetBossUserId(int boss = 0);
native bool FF2_GetBossSpecial(int boss = 0, char[] buffer, int bufferLength, int bossMeaning = 0);

void Gamemodes_MarkOptional()
{
	MarkNativeAsOptional("FF2_IsFF2Enabled");
	MarkNativeAsOptional("FF2_GetBossUserId");
	MarkNativeAsOptional("FF2_GetBossSpecial");
}

void Gamemodes_Init()
{
	HookEvent("arena_round_start", Event_FF2RoundStart);
	HookEvent("mvm_begin_wave", Event_MachineAttacksWave);
	HookEvent("teamplay_round_start", Event_OrangeRoundStart, EventHookMode_PostNoCopy);
	g_cvOrangeNoCapWin = CreateConVar("titan_orange_no_cap_win", "1",
		"On Orange servers / cp_orange_ maps, capturing control points does not win the round (0 = off)", _, true, 0.0, true, 1.0);
	g_cvOrangeNoCapWin.AddChangeHook(OnOrangeNoCapWinChanged);
	Gamemodes_OrangeRestrictCapWin(); // late load
}

bool Seasonal_IsOrange()
{
	return Seasonal_ServerTypeContains("Orange") || Seasonal_MapContains("cp_orange_");
}

/** Orange: no round win by capping (#344). Map entities respawn every round, so this runs at each round start. */
void Gamemodes_OrangeRestrictCapWin()
{
	if (g_cvOrangeNoCapWin == null || !g_cvOrangeNoCapWin.BoolValue || !Seasonal_IsOrange())
	{
		return;
	}
	Gamemodes_RestrictCapWin("team_control_point_master", "cpm_restrict_team_cap_win");
	Gamemodes_RestrictCapWin("team_control_point_round", "cpr_restrict_team_cap_win");
}

void Gamemodes_RestrictCapWin(const char[] classname, const char[] key)
{
	int entity = -1;
	while ((entity = FindEntityByClassname(entity, classname)) != -1)
	{
		if (HasEntProp(entity, Prop_Data, "m_iInvalidCapWinner"))
		{
			SetEntProp(entity, Prop_Data, "m_iInvalidCapWinner", CAP_WIN_RESTRICT_BOTH);
		}
		else
		{
			DispatchKeyValueInt(entity, key, CAP_WIN_RESTRICT_BOTH);
		}
	}
}

public void Event_OrangeRoundStart(Event event, const char[] name, bool dontBroadcast)
{
	Gamemodes_OrangeRestrictCapWin();
}

public void OnOrangeNoCapWinChanged(ConVar convar, const char[] oldValue, const char[] newValue)
{
	Gamemodes_OrangeRestrictCapWin();
}

void Gamemodes_OnMapStart()
{
	if (Seasonal_IsSF2())
	{
		CreateTimer(300.0, Timer_SF2BossPackVote, _, TIMER_FLAG_NO_MAPCHANGE);
	}
}

public Action Timer_SF2BossPackVote(Handle timer)
{
	if (Seasonal_IsSF2())
	{
		ServerCommand("sm_sf2_bosspack_vote");
	}
	return Plugin_Stop;
}

/** SF2 forward (legacy SF2_OnClientCollectPage in titan/event.sp). */
public void SF2_OnClientCollectPage(int pageEnt, int collector)
{
	for (int client = 1; client <= MaxClients; client++)
	{
		if (Seasonal_IsHuman(client) && GetClientTeam(client) == view_as<int>(TFTeam_Red))
		{
			Seasonal_AwardXP(client, SF2_PAGE_MILLI_XP, "pageCollected");
		}
	}
}

/** SF2 forward (legacy SF2_OnClientEscape in titan/event.sp). */
public void SF2_OnClientEscape(int client)
{
	if (Seasonal_IsHuman(client) && GetClientTeam(client) == view_as<int>(TFTeam_Red))
	{
		Seasonal_AwardXP(client, SF2_ESCAPE_MILLI_XP, "escaped");
	}
}

public void Event_FF2RoundStart(Event event, const char[] name, bool dontBroadcast)
{
	if (!Seasonal_ServerTypeContains("Freak Fortress") || !LibraryExists("freak_fortress_2") || !FF2_IsFF2Enabled())
	{
		return;
	}
	int boss = GetClientOfUserId(FF2_GetBossUserId(0));
	if (boss <= 0 || !IsClientInGame(boss) || !IsFakeClient(boss))
	{
		return;
	}
	char special[MAX_NAME_LENGTH];
	if (FF2_GetBossSpecial(0, special, sizeof(special)))
	{
		SetClientInfo(boss, "name", special);
	}
}

public void Event_MachineAttacksWave(Event event, const char[] name, bool dontBroadcast)
{
	if (!Seasonal_IsMachineAttacks())
	{
		return;
	}
	PrintToChatAll("%sInstall the premium upgrades hud to get free access to more upgrades. Type \x074BDEFF/pu\x07FFFFFF into chat to download and install it from our website.", SEASONAL_TAG);
	if (Seasonal_MapContains("mvm_ma_ep13_") || Seasonal_MapContains("mvm_ma_ep14_") || Seasonal_MapContains("mvm_ma_ep15_")
		|| Seasonal_MapContains("mvm_ma_ep16_") || Seasonal_MapContains("mvm_ma_ep16b_"))
	{
		PrintToChatAll("%sWarning: Due to their poor map optimizations, Episodes 13 and up are known to crash the server and/or players.", SEASONAL_TAG);
	}
}
