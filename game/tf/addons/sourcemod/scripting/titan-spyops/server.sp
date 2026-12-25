// titan-spyops: may an operation run here, and no team contract at the same time. titan-missions has no native for
// that, so this asks its own staff command and keeps `titan_sidequests` at 0 for as long as the operation runs.

static ConVar s_cvContracts;   // titan_sidequests while it is held at 0, else null
static char s_sContractsBefore[16];

/** Why no operation can start on this server now, or true. */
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
		strcopy(reason, maxlen, "it needs a koth, cp, pl, plr, ctf or sd map");
		return false;
	}
	char mode[128];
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
			strcopy(reason, maxlen, "a zombie mode runs here");
			return false;
		}
	}
	if (Server_HasStages())
	{
		strcopy(reason, maxlen, "this map plays in stages or as arena");
		return false;
	}
	if (GameRules_GetRoundState() != RoundState_RoundRunning || GameRules_GetProp("m_bInSetup") != 0
		|| GameRules_GetProp("m_bInWaitingForPlayers") != 0)
	{
		strcopy(reason, maxlen, "no round is running yet, try again when the setup is over");
		return false;
	}
	ConVar contracts = FindConVar("titan_sidequests");
	if (contracts == null || !contracts.BoolValue)
	{
		strcopy(reason, maxlen, "team contracts are off here (titan_sidequests), and it needs them for its rewards");
		return false;
	}
	return true;
}

static bool Server_HasStages()
{
	int stage = -1, stages = 0;
	while ((stage = FindEntityByClassname(stage, "team_control_point_round")) != -1)
	{
		stages++;
	}
	return stages > 1 || FindEntityByClassname(-1, "tf_logic_arena") != -1;
}

/**
 * Does a team contract run? titan-missions lists it in the answer to its staff command, which starts nothing without
 * an argument. Not inside a command: a server command within another one can lose the first one's output.
 */
bool Server_ContractRuns()
{
	static char answer[4096];
	answer[0] = '\0';
	ServerCommandEx(answer, sizeof(answer), "sm_forcecontract");
	return StrContains(answer, "Running:") != -1;
}

/** No team contract may start from now on. */
void Server_HoldContracts()
{
	if (s_cvContracts != null)
	{
		return;
	}
	s_cvContracts = FindConVar("titan_sidequests");
	if (s_cvContracts == null)
	{
		return;
	}
	s_cvContracts.GetString(s_sContractsBefore, sizeof(s_sContractsBefore));
	s_cvContracts.SetInt(0);
	AddCommandListener(Listener_NoContract, "sm_startmission");
	AddCommandListener(Listener_NoContract, "sm_setmission");
}

/** Once a second: a config or a person turned them on again. That value comes back when the operation is over. */
void Server_KeepContracts()
{
	if (s_cvContracts != null && s_cvContracts.IntValue != 0)
	{
		s_cvContracts.GetString(s_sContractsBefore, sizeof(s_sContractsBefore));
		s_cvContracts.SetInt(0);
	}
}

void Server_ReleaseContracts()
{
	if (s_cvContracts == null)
	{
		return;
	}
	RemoveCommandListener(Listener_NoContract, "sm_startmission");
	RemoveCommandListener(Listener_NoContract, "sm_setmission");
	if (s_cvContracts.IntValue == 0)
	{
		s_cvContracts.SetString(s_sContractsBefore);
	}
	s_cvContracts = null;
}

public Action Listener_NoContract(int client, const char[] command, int argc)
{
	if (client == 0 || CheckCommandAccess(client, command, ADMFLAG_CONFIG))
	{
		ReplyToCommand(client, "%sA spy operation runs: no team contract until it is over (sm_spyops stop).", TITAN_TAG_PLAIN);
	}
	return Plugin_Stop;
}
