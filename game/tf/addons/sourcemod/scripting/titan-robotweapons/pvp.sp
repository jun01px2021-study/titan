// titan-robotweapons: Titan loadout weapons on every map, not only MvM (#1648).
// They are off in modes with their own weapons, in matches, in Medieval mode and
// in melee-only Sudden Death; the player reads why in chat. Where players fight
// players a custom weapon's stats stay within the list in pvp-rules.sp, on x1000
// servers they do not. A weapon a server bans (Machine Attacks) is taken away by
// that server's own plugin, which says why.

/* What the player was told in this life: the class and why, 0 for nothing. */
static int s_iPvpTold[MAXPLAYERS + 1];

void Pvp_Start()
{
	HookEvent("player_death", Pvp_OnDeath);
}

public void Pvp_OnDeath(Event event, const char[] name, bool dontBroadcast)
{
	Pvp_ForgetTold(GetClientOfUserId(event.GetInt("userid")));
}

void Pvp_ForgetTold(int client)
{
	s_iPvpTold[client] = 0;
}

/** Whether to tell the player now why they do not get a weapon: once per life and class, not at every resupply. */
bool Pvp_MayTell(int client, int classType, PvpOff off)
{
	return s_iPvpTold[client] != Pvp_ToldKey(classType, off);
}

void Pvp_SetTold(int client, int classType, PvpOff off)
{
	s_iPvpTold[client] = Pvp_ToldKey(classType, off);
}

static int Pvp_ToldKey(int classType, PvpOff off)
{
	return classType * 16 + view_as<int>(off);
}

/** Why loadout weapons are off now, PvpOff_None when they are on. titan_robotweapons_loadout 2: on everywhere. */
PvpOff Pvp_Off()
{
	if (g_cvLoadout.IntValue == 2)
	{
		return PvpOff_None;
	}
	char mode[64];
	if (GetFeatureStatus(FeatureType_Native, "TitanMode_GetId") == FeatureStatus_Available)
	{
		TitanMode_GetId(mode, sizeof(mode));
	}
	return Pvp_OffFor(Titan_IsMvM(), mode, Pvp_IsOn("mp_tournament"), GameRules_GetProp("m_bPlayingMedieval") != 0,
		Pvp_IsOn("mp_stalemate_meleeonly") && GameRules_GetRoundState() == RoundState_Stalemate);
}

static bool Pvp_IsOn(const char[] convar)
{
	ConVar cv = FindConVar(convar);
	return cv != null && cv.BoolValue;
}

/** The mode is known a moment after the map starts: weapons given before that go when it has its own. */
public void TitanMode_OnChanged(const char[] id, const char[] gamemode)
{
	if (Pvp_Off() == PvpOff_None)
	{
		return;
	}
	for (int client = 1; client <= MaxClients; client++)
	{
		if (RobotWeapons_IsHuman(client) && IsPlayerAlive(client) && Loadout_HasGiven(client))
		{
			Regive_Schedule(client, false, true);
		}
	}
}

/** Players fight players here with normal weapons, so a custom weapon keeps to the limits. */
static bool Pvp_IsLimited()
{
	return !Titan_IsMvM() && !Pvp_IsOn("tf2x1000_enabled");
}

/** Put a custom weapon's stats on it: its own in MvM and on x1000 servers, within the limits against players. */
void Pvp_SetStats(int weapon, const RobotWeaponItem item)
{
	int attrs[TITAN_FOUND_ATTRS_MAX];
	float values[TITAN_FOUND_ATTRS_MAX];
	int count = item.attrCount;
	for (int i = 0; i < count; i++)
	{
		attrs[i] = item.attrs[i];
		values[i] = item.values[i];
	}
	if (Pvp_IsLimited())
	{
		count = Pvp_Limit(item.classname, attrs, values, count);
	}
	for (int i = 0; i < count; i++)
	{
		TF2Attrib_SetByDefIndex(weapon, attrs[i], values[i]);
	}
}
