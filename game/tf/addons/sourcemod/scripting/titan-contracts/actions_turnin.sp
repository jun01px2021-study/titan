// titan-contracts: turn in, its result and rewards (server-side values; shared helpers: actions.sp).

/* --------------------------------- turn in --------------------------------- */

void Actions_TurnIn(int client)
{
	if (!g_Contract[client].active || g_Contract[client].status != CONTRACT_STATUS_COMPLETE)
	{
		return;
	}
	Titan_ShowLoading(client, "Transmitting Results..", TitanLoading_Slash);
	JSONObject payload = new JSONObject();
	payload.SetString("runId", g_Contract[client].runId);
	if (TitanAPI_Emit(client, TITAN_EV_CONTRACTS_TURN_IN, payload, TITAN_EV_CONTRACTS_TURN_IN_FLAGS))
	{
		g_Contract[client].status = CONTRACT_STATUS_TURNING_IN;
		g_fActionAt[client] = GetEngineTime();
		EmitSoundToClient(client, SND_DECODE);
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
	// The decode sound started at the press: the round trip is part of its 4.2 s.
	float decode = 4.2;
	if (g_fActionAt[client] > 0.0)
	{
		decode -= GetEngineTime() - g_fActionAt[client];
	}
	if (decode < 0.1)
	{
		decode = 0.1;
	}
	bool late = Actions_IsLate(client);
	Contracts_ActionDone(client, "turnin");
	Titan_HideLoading(client);
	if (status != TitanEvent_Applied && status != TitanEvent_Duplicate)
	{
		if (g_Contract[client].status == CONTRACT_STATUS_TURNING_IN)
		{
			g_Contract[client].status = CONTRACT_STATUS_COMPLETE;
		}
		if (StrEqual(code, "NOT_COMPLETE"))
		{
			Titan_PrintToChat(client, "This contract is not ready to turn in.");
		}
		Actions_Unavailable(client, status);
		Actions_Refresh(client);
		return;
	}
	// Legacy pacing: decode (4.2 s from the press) → accepted sound → rewards 2 s later.
	DataPack pack = new DataPack();
	pack.WriteCell(GetClientUserId(client));
	JSONArray rewards = result != null && result.HasKey("rewards") ? view_as<JSONArray>(result.Get("rewards")) : null;
	int count = rewards != null ? rewards.Length : 0;
	pack.WriteCell(count);
	char label[128], quality[32];
	for (int i = 0; i < count; i++)
	{
		JSONObject reward = view_as<JSONObject>(rewards.Get(i));
		label[0] = '\0';
		quality[0] = '\0';
		if (reward != null)
		{
			reward.GetString("label", label, sizeof(label));
			reward.GetString("quality", quality, sizeof(quality));
			delete reward;
		}
		pack.WriteString(label);
		pack.WriteString(quality);
	}
	pack.WriteCell(late);
	delete rewards;
	CreateTimer(decode, Actions_Timer_Accepted, pack, TIMER_FLAG_NO_MAPCHANGE | TIMER_DATA_HNDL_CLOSE);
}

public Action Actions_Timer_Accepted(Handle timer, DataPack pack)
{
	pack.Reset();
	int client = GetClientOfUserId(pack.ReadCell());
	if (client <= 0)
	{
		return Plugin_Stop;
	}
	EmitSoundToClient(client, Objective_IsHalloween() ? SND_ACCEPTED_HALLOWEEN : SND_ACCEPTED);
	// Clone for the second stage (this pack is closed with this timer).
	DataPack next = new DataPack();
	next.WriteCell(GetClientUserId(client));
	int count = pack.ReadCell();
	next.WriteCell(count);
	char label[128], quality[32];
	for (int i = 0; i < count; i++)
	{
		pack.ReadString(label, sizeof(label));
		pack.ReadString(quality, sizeof(quality));
		next.WriteString(label);
		next.WriteString(quality);
	}
	next.WriteCell(pack.ReadCell());
	CreateTimer(2.0, Actions_Timer_Rewards, next, TIMER_FLAG_NO_MAPCHANGE | TIMER_DATA_HNDL_CLOSE);
	return Plugin_Stop;
}

public Action Actions_Timer_Rewards(Handle timer, DataPack pack)
{
	pack.Reset();
	int client = GetClientOfUserId(pack.ReadCell());
	if (client <= 0)
	{
		return Plugin_Stop;
	}
	int count = pack.ReadCell();
	char label[128], quality[32];
	for (int i = 0; i < count; i++)
	{
		pack.ReadString(label, sizeof(label));
		pack.ReadString(quality, sizeof(quality));
		Objective_PrintRewardAll(client, "earned from a contract", quality, label);
	}
	Cache_Clear(client);
	Actions_Refresh(client);
	if (!pack.ReadCell())
	{
		ConTracker_Open(client);
	}
	return Plugin_Stop;
}
