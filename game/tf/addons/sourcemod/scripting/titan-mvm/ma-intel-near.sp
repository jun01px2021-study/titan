// titan-mvm: the Machine Attacks buff intel without trusting touch (#987, reopened 22 Dec).
//
// The Touch hook (ma-intel.sp) never logged a pickup on the live servers: it checked the flag's team at
// spawn, before TF2 sets it, and skipped every flag. Touch may still miss a flag, so on mvm_ma_ maps a
// repeating 0.2 s check also picks a RED flag up for a living RED human standing on it (within
// MA_INTEL_NEAR_PICK units across, and between 40 below and 80 above the flag). Same rules as a touch
// (MaIntel_TryPick), and the pickup log line says which way it came ("by touch" or "by distance").
//
// The maps give the buff with a trigger_add_tf_player_condition parented to the flag (ep 15: condition
// 72 for 180 s, killed 1 s after pickup). In case that trigger never touches the carrier either, a
// pickup also gives the carrier the condition of each enabled one parented to the flag, unless its
// filter is the robots' (allow_b...): the bomb briefcase's robot trigger starts disabled anyway.
//
// A RED human within MA_INTEL_NEAR_NOTE units of a flag at home who did not get it is logged once per
// flag every 15 s with the reason, so a live report can be checked against the server log.

#define MA_INTEL_NEAR_PICK  48.0
#define MA_INTEL_NEAR_NOTE  160.0
#define MA_INTEL_NEAR_EVERY 15.0

int g_iMaIntelNearGen;
float g_fMaIntelNearLog[MA_INTEL_ENTITIES];

void MaIntelNear_OnMapStart()
{
	g_iMaIntelNearGen++;
	for (int i = 0; i < MA_INTEL_ENTITIES; i++)
	{
		g_fMaIntelNearLog[i] = 0.0;
	}
	if (g_bMaIntelMap)
	{
		CreateTimer(0.2, MaIntelNear_Timer, g_iMaIntelNearGen, TIMER_REPEAT | TIMER_FLAG_NO_MAPCHANGE);
	}
}

public Action MaIntelNear_Timer(Handle timer, int gen)
{
	if (gen != g_iMaIntelNearGen || !g_bMaIntelMap)
	{
		return Plugin_Stop;
	}
	int flag = -1;
	while ((flag = FindEntityByClassname(flag, "item_teamflag")) != -1)
	{
		if (flag <= MaxClients || flag >= MA_INTEL_ENTITIES || !g_bMaIntelHooked[flag] || g_iMaIntelCarrier[flag] != 0
			|| GetEntProp(flag, Prop_Send, "m_iTeamNum") != view_as<int>(TFTeam_Red))
		{
			continue;
		}
		if (!g_bMaIntelSeen[flag])
		{
			g_bMaIntelSeen[flag] = true;
			char spawned[64];
			GetEntPropString(flag, Prop_Data, "m_iName", spawned, sizeof(spawned));
			LogMessage("Machine Attacks buff intel (#987): RED flag %s is out, humans can take it", spawned);
		}
		float at[3];
		GetEntPropVector(flag, Prop_Data, "m_vecAbsOrigin", at);
		for (int client = 1; client <= MaxClients; client++)
		{
			if (!IsClientInGame(client) || IsFakeClient(client) || !IsPlayerAlive(client) || GetClientTeam(client) != view_as<int>(TFTeam_Red))
			{
				continue;
			}
			float pos[3];
			GetClientAbsOrigin(client, pos);
			float across = SquareRoot((pos[0] - at[0]) * (pos[0] - at[0]) + (pos[1] - at[1]) * (pos[1] - at[1]));
			float height = pos[2] - at[2];
			if (across > MA_INTEL_NEAR_NOTE || FloatAbs(height) > MA_INTEL_NEAR_NOTE)
			{
				continue;
			}
			char why[64];
			if (across <= MA_INTEL_NEAR_PICK && height >= -40.0 && height <= 80.0)
			{
				MaIntel_TryPick(flag, client, "distance", why, sizeof(why));
				if (g_iMaIntelCarrier[flag] != 0)
				{
					break;
				}
			}
			else
			{
				FormatEx(why, sizeof(why), "not on it (%.0f across, %.0f high)", across, height);
			}
			MaIntelNear_Note(flag, client, why);
		}
	}
	return Plugin_Continue;
}

void MaIntelNear_Note(int flag, int client, const char[] why)
{
	float now = GetGameTime();
	if (why[0] == '\0' || now < g_fMaIntelNearLog[flag])
	{
		return;
	}
	g_fMaIntelNearLog[flag] = now + MA_INTEL_NEAR_EVERY;
	char name[64];
	GetEntPropString(flag, Prop_Data, "m_iName", name, sizeof(name));
	LogMessage("Machine Attacks buff intel (#987): %L near %s, not picked up: %s", client, name, why);
}

/** Gives the carrier the conditions of the enabled condition triggers parented to the flag; how many. */
int MaIntel_GiveBuffs(int flag, int client)
{
	int given = 0;
	int trigger = -1;
	while ((trigger = FindEntityByClassname(trigger, "trigger_add_tf_player_condition")) != -1)
	{
		if (GetEntPropEnt(trigger, Prop_Data, "m_hMoveParent") != flag || !HasEntProp(trigger, Prop_Data, "m_nCondition")
			|| (HasEntProp(trigger, Prop_Data, "m_bDisabled") && GetEntProp(trigger, Prop_Data, "m_bDisabled") != 0))
		{
			continue;
		}
		char filter[64];
		GetEntPropString(trigger, Prop_Data, "m_iFilterName", filter, sizeof(filter));
		if (StrContains(filter, "allow_b", false) == 0)
		{
			continue;
		}
		int condition = GetEntProp(trigger, Prop_Data, "m_nCondition");
		float duration = HasEntProp(trigger, Prop_Data, "m_flDuration") ? GetEntPropFloat(trigger, Prop_Data, "m_flDuration") : 30.0;
		TF2_AddCondition(client, view_as<TFCond>(condition), duration <= 0.0 ? TFCondDuration_Infinite : duration);
		given++;
	}
	return given;
}
