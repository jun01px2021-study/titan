// titan-infection: may the mode run here, and what it changes on the server while it does: the balance settings,
// sm_servertype and the map's own objectives. Everything is put back when it stops.

#define SERVER_HELD_MAX 64

static const char s_sCvars[][] = { "mp_autoteambalance", "mp_teams_unbalance_limit", "mp_scrambleteams_auto", "tf_dropped_weapon_lifetime" };
static char s_sCvarBefore[sizeof(s_sCvars)][32];
static char s_sTypeBefore[128];
static bool s_bApplied;

static int s_iHeld[SERVER_HELD_MAX] = { INVALID_ENT_REFERENCE, ... };
static bool s_bHeldTimer[SERVER_HELD_MAX];

/** Why the modes cannot run on this server now, or true. */
bool Server_CanRun(char[] reason, int maxlen)
{
	char path[PLATFORM_MAX_PATH], map[PLATFORM_MAX_PATH];
	GetCurrentMap(path, sizeof(path));
	GetMapDisplayName(path, map, sizeof(map));
	if (Titan_IsMvM())
	{
		strcopy(reason, maxlen, "this is Mann vs. Machine");
		return false;
	}
	if (TitanNoPay_Is())
	{
		strcopy(reason, maxlen, "this is an Idle or Sandbox server");
		return false;
	}
	if (!Rules_MapOk(map))
	{
		strcopy(reason, maxlen, "it needs a koth, cp, pl, plr, ctf, sd or zombie map");
		return false;
	}
	char mode[64];
	if (GetFeatureStatus(FeatureType_Native, "TitanMode_GetId") == FeatureStatus_Available)
	{
		TitanMode_GetId(mode, sizeof(mode));
	}
	if (!Rules_ModeOk(mode))
	{
		FormatEx(reason, maxlen, "another game mode runs here (%s)", mode);
		return false;
	}
	char other[32];
	if (TitanEventMode_OtherRuns(other, sizeof(other)))
	{
		FormatEx(reason, maxlen, "another event runs here, %s stop ends it", other);
		return false;
	}
	ConVar type = FindConVar("sm_servertype");
	if (type != null)
	{
		type.GetString(mode, sizeof(mode));
		if (StrContains(mode, "Zombie", false) != -1)
		{
			strcopy(reason, maxlen, "a zombie mode already runs here");
			return false;
		}
	}
	int stage = -1, stages = 0;
	while ((stage = FindEntityByClassname(stage, "team_control_point_round")) != -1)
	{
		stages++;
	}
	if (stages > 1 || FindEntityByClassname(-1, "tf_logic_arena") != -1)
	{
		strcopy(reason, maxlen, "this map plays in stages or as arena");
		return false;
	}
	return true;
}

void Server_Apply(InfectionKind kind)
{
	for (int i = 0; i < sizeof(s_sCvars); i++)
	{
		ConVar cvar = FindConVar(s_sCvars[i]);
		if (cvar != null)
		{
			cvar.GetString(s_sCvarBefore[i], sizeof(s_sCvarBefore[]));
			cvar.SetInt(0);
		}
	}
	ConVar type = FindConVar("sm_servertype");
	if (type != null)
	{
		type.GetString(s_sTypeBefore, sizeof(s_sTypeBefore));
		type.SetString(kind == InfectionKind_Escape ? INF_TYPE_ESCAPE : INF_TYPE_INFECTION);
	}
	s_bApplied = true;
}

void Server_Restore()
{
	if (!s_bApplied)
	{
		return;
	}
	s_bApplied = false;
	for (int i = 0; i < sizeof(s_sCvars); i++)
	{
		ConVar cvar = FindConVar(s_sCvars[i]);
		if (cvar != null)
		{
			cvar.SetString(s_sCvarBefore[i]);
		}
	}
	ConVar type = FindConVar("sm_servertype");
	if (type != null)
	{
		char now[128];
		type.GetString(now, sizeof(now));
		// Somebody else set it meanwhile (a map's config): theirs stays.
		if (StrEqual(now, INF_TYPE_ESCAPE) || StrEqual(now, INF_TYPE_INFECTION))
		{
			type.SetString(s_sTypeBefore);
		}
	}
}

/** Points, carts and flags are off and the map's clocks stand still: the mode decides who wins. Once a second, so what
 *  the map makes or turns on later is held too. A setup or waiting clock runs out first. */
void Server_HoldMap()
{
	int ent = -1;
	while ((ent = FindEntityByClassname(ent, "trigger_capture_area")) != -1)
	{
		if (!Server_IsOff(ent) && Server_Remember(ent, false))
		{
			AcceptEntityInput(ent, "Disable");
		}
	}
	ent = -1;
	while ((ent = FindEntityByClassname(ent, "item_teamflag")) != -1)
	{
		if (!Server_IsOff(ent) && Server_Remember(ent, false))
		{
			AcceptEntityInput(ent, "ForceDrop");
			AcceptEntityInput(ent, "Disable");
		}
	}
	if (GameRules_GetProp("m_bInSetup") != 0 || GameRules_GetProp("m_bInWaitingForPlayers") != 0)
	{
		return;
	}
	ent = -1;
	while ((ent = FindEntityByClassname(ent, "team_round_timer")) != -1)
	{
		if (GetEntProp(ent, Prop_Send, "m_bTimerPaused") == 0 && Server_Remember(ent, true))
		{
			AcceptEntityInput(ent, "Pause");
		}
	}
}

/** `undo`: turn on again what was held; false at the end of the map, where it all goes anyway. */
void Server_ReleaseMap(bool undo)
{
	for (int i = 0; i < SERVER_HELD_MAX; i++)
	{
		int ent = EntRefToEntIndex(s_iHeld[i]);
		s_iHeld[i] = INVALID_ENT_REFERENCE;
		if (undo && ent != INVALID_ENT_REFERENCE && ent > 0)
		{
			AcceptEntityInput(ent, s_bHeldTimer[i] ? "Resume" : "Enable");
		}
	}
}

static bool Server_IsOff(int ent)
{
	if (HasEntProp(ent, Prop_Send, "m_bDisabled"))
	{
		return GetEntProp(ent, Prop_Send, "m_bDisabled") != 0;
	}
	return HasEntProp(ent, Prop_Data, "m_bDisabled") && GetEntProp(ent, Prop_Data, "m_bDisabled") != 0;
}

/** Notes what has to be turned on again. False when the list is full: such an entity is left alone. */
static bool Server_Remember(int ent, bool timer)
{
	int ref = EntIndexToEntRef(ent), free = -1;
	for (int i = 0; i < SERVER_HELD_MAX; i++)
	{
		if (s_iHeld[i] == ref)
		{
			return true;
		}
		if (free == -1 && EntRefToEntIndex(s_iHeld[i]) == INVALID_ENT_REFERENCE)
		{
			free = i;
		}
	}
	if (free == -1)
	{
		return false;
	}
	s_iHeld[free] = ref;
	s_bHeldTimer[free] = timer;
	return true;
}
