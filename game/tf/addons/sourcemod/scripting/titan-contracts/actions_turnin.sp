// titan-contracts: turn in, its result and rewards (server-side values; shared helpers: actions.sp).
// "Turn in all ready" (#2029) sends one after the other: each waits for the answer to the one before.

/** The player turns in every finished contract: the next one goes when this one is answered. */
static bool s_bTurnInAll[MAXPLAYERS + 1];

void Actions_ResetTurnInAll(int client)
{
	s_bTurnInAll[client] = false;
}

/** Finished, and no bonus is still open: turning it in gives up nothing. */
static bool Actions_IsReady(int client, int n)
{
	return g_Contract[client][n].active && g_Contract[client][n].status == CONTRACT_STATUS_COMPLETE
		&& Contracts_BonusOpen(client, n) == 0;
}

static int Actions_ReadyCount(int client)
{
	int count = 0;
	for (int n = 0; n < g_iHeld[client]; n++)
	{
		count += Actions_IsReady(client, n) ? 1 : 0;
	}
	return count;
}

/** The first row of the Contracts menu when two or more are ready. */
void Actions_AddTurnInAll(int client, Menu menu)
{
	int ready = Actions_ReadyCount(client);
	if (ready > 1)
	{
		char line[48];
		FormatEx(line, sizeof(line), "Turn in all ready (%d)", ready);
		menu.AddItem("turnin", line);
	}
}

void Actions_TurnInAll(int client)
{
	if (Actions_OtherWaits(client))
	{
		return;
	}
	s_bTurnInAll[client] = true;
	if (!Actions_TurnInNext(client))
	{
		ConTracker_Open(client);
	}
}

/** Sends the next finished contract; false when there is none, or it could not be sent. */
static bool Actions_TurnInNext(int client)
{
	for (int n = 0; n < g_iHeld[client]; n++)
	{
		if (Actions_IsReady(client, n))
		{
			char runId[32];
			strcopy(runId, sizeof(runId), g_Contract[client][n].runId);
			Actions_TurnIn(client, runId);
			break;
		}
	}
	s_bTurnInAll[client] = s_bTurnInAll[client] && Contracts_ActionBusy(client);
	return s_bTurnInAll[client];
}

/* --------------------------------- turn in --------------------------------- */

void Actions_TurnIn(int client, const char[] runId)
{
	int n = Places_Find(client, runId);
	if (n == -1 || g_Contract[client][n].status != CONTRACT_STATUS_COMPLETE)
	{
		return;
	}
	// One request at a time: its result names no contract, the plugin remembers which one it is about.
	if (Actions_OtherWaits(client, runId))
	{
		return;
	}
	Titan_ShowLoading(client, "Transmitting Results..", TitanLoading_Slash);
	if (Progress_Pending(client, n))
	{
		TitanAPI_FlushCounters(client, true); // the last points of a bonus go first (#1795)
	}
	JSONObject payload = new JSONObject();
	payload.SetString("runId", runId);
	if (TitanAPI_Emit(client, TITAN_EV_CONTRACTS_TURN_IN, payload, TITAN_EV_CONTRACTS_TURN_IN_FLAGS))
	{
		g_Contract[client][n].status = CONTRACT_STATUS_TURNING_IN;
		Contracts_ActionStart(client, runId, true);
		EmitSoundToClient(client, SND_DECODE, _, SNDCHAN_STATIC);
	}
	else
	{
		Titan_HideLoading(client);
		Titan_PrintToChat(client, "Service temporarily unavailable. Please try again later.");
	}
	delete payload;
}

void Actions_OnTurnInResult(const char[] steamId64, TitanEventStatus status, const char[] code, JSONObject result)
{
	int client = TitanAPI_FindClientBySteamId64(steamId64);
	if (client <= 0 || status == TitanEvent_Retry)
	{
		return;
	}
	bool late = Actions_IsLate(client);
	Contracts_ActionDone(client, "turnin");
	Titan_HideLoading(client);
	if (IsClientInGame(client))
	{
		StopSound(client, SNDCHAN_STATIC, SND_DECODE);
	}
	if (status != TitanEvent_Applied && status != TitanEvent_Duplicate)
	{
		int n = Places_Find(client, g_sActionRun[client]);
		if (n != -1 && g_Contract[client][n].status == CONTRACT_STATUS_TURNING_IN)
		{
			g_Contract[client][n].status = CONTRACT_STATUS_COMPLETE;
		}
		if (StrEqual(code, "NOT_COMPLETE"))
		{
			Titan_PrintToChat(client, "This contract is not ready to turn in.");
		}
		s_bTurnInAll[client] = false;
		Actions_Unavailable(client, status);
		Actions_Refresh(client);
		return;
	}
	if (!IsClientInGame(client))
	{
		return; // on the way to the next map: titan-api tells them there
	}
	// The rewards show with the answer: the old 4.2 s + 2 s of pacing made players
	// wait for something they already had (#1516).
	EmitSoundToClient(client, Objective_IsHalloween() ? SND_ACCEPTED_HALLOWEEN : SND_ACCEPTED);
	JSONArray rewards = result != null && result.HasKey("rewards") ? view_as<JSONArray>(result.Get("rewards")) : null;
	char label[128], quality[32];
	for (int i = 0; rewards != null && i < rewards.Length; i++)
	{
		JSONObject reward = view_as<JSONObject>(rewards.Get(i));
		if (reward == null)
		{
			continue;
		}
		reward.GetString("label", label, sizeof(label));
		reward.GetString("quality", quality, sizeof(quality));
		delete reward;
		Objective_PrintRewardAll(client, "earned from a contract", quality, label);
	}
	delete rewards;
	Places_Close(client, g_sActionRun[client]);
	Panel_Refresh(client);
	if (s_bTurnInAll[client] && !late && Actions_TurnInNext(client))
	{
		return; // the last one reads the new state and opens the menu
	}
	if (s_bTurnInAll[client] && Actions_ReadyCount(client) > 0)
	{
		Titan_PrintToChat(client, "The server is slow. More contracts are ready to turn in: !contracts");
	}
	s_bTurnInAll[client] = false;
	Actions_Refresh(client);
	if (!late)
	{
		ConTracker_Open(client);
	}
}
