// titan-api: counter batches the server holds (BUDGET_HELD) and applies later
// (#1945). Their points stay in flight (counters.sp), but that count is freed
// when a player leaves or the map changes. A full snapshot lists the batches
// the server still holds, from any server the player was on, so the points
// count again: a contract shows the same number after a map change.

/** Batches the last full snapshot listed (flight key -> true). */
static StringMap s_Listed[MAXPLAYERS + 1];
/** A batch restored since the goal plugins last looked, "" = none. */
static char s_sTell[MAXPLAYERS + 1][EVENT_ID_LEN];
/** Batches that got their final result: a snapshot asked for before it still lists them. */
static StringMap s_Settled;

/** The in-flight key of a batch: its seq, or the whole id of a batch from another server. */
void Held_FlightKey(const char[] eventId, char[] key, int maxlen)
{
	int seq = SeqFromEventId(eventId);
	if (seq > 0)
	{
		IntToString(seq, key, maxlen);
		return;
	}
	strcopy(key, maxlen, eventId);
}

/** The server applied this batch or gave it up. */
void Held_Settled(const char[] eventId)
{
	if (s_Settled == null)
	{
		s_Settled = new StringMap();
	}
	if (s_Settled.Size > 2048)
	{
		s_Settled.Clear(); // a snapshot answers within seconds; an old id never returns
	}
	s_Settled.SetValue(eventId, true);
}

/**
 * The `held` list of a full snapshot. Batches this connection does not know
 * count as in flight from now on; ones listed before and gone now are settled
 * (their notice was lost). No list = the server does not say: change nothing.
 */
void Held_Apply(int client, JSONObject data)
{
	if (g_CountersInFlightBySeq[client] == null || !data.HasKey("held") || data.IsNull("held"))
	{
		return;
	}
	JSONArray list = view_as<JSONArray>(data.Get("held"));
	StringMap listed = new StringMap();
	char eventId[EVENT_ID_LEN], flight[EVENT_ID_LEN];
	for (int i = 0; i < list.Length; i++)
	{
		JSONObject batch = view_as<JSONObject>(list.Get(i));
		bool settled;
		batch.GetString("eventId", eventId, sizeof(eventId));
		if (s_Settled == null || !s_Settled.GetValue(eventId, settled))
		{
			Held_FlightKey(eventId, flight, sizeof(flight));
			listed.SetValue(flight, true);
			JSONObject counters = view_as<JSONObject>(batch.Get("counters"));
			if (Held_Restore(client, flight, counters))
			{
				strcopy(s_sTell[client], sizeof(s_sTell[]), eventId);
			}
			delete counters;
		}
		delete batch;
	}
	delete list;
	Held_DropGone(client, listed);
	delete s_Listed[client];
	s_Listed[client] = listed;
}

/** Count one held batch as in flight. False when it is there already. */
static bool Held_Restore(int client, const char[] flight, JSONObject counters)
{
	StringMap points;
	if (g_CountersInFlightBySeq[client].GetValue(flight, points))
	{
		return false;
	}
	points = new StringMap();
	char key[KEY_LEN];
	JSONObjectKeys keys = counters.Keys();
	while (keys.ReadKey(key, sizeof(key)))
	{
		int delta = counters.GetInt(key);
		int inFlight;
		g_CountersInFlight[client].GetValue(key, inFlight);
		g_CountersInFlight[client].SetValue(key, inFlight + delta);
		points.SetValue(key, delta);
	}
	delete keys;
	g_CountersInFlightBySeq[client].SetValue(flight, points);
	return true;
}

static void Held_DropGone(int client, StringMap listed)
{
	if (s_Listed[client] == null)
	{
		return;
	}
	StringMapSnapshot before = s_Listed[client].Snapshot();
	char flight[EVENT_ID_LEN];
	for (int i = 0; i < before.Length; i++)
	{
		bool still;
		before.GetKey(i, flight, sizeof(flight));
		if (!listed.GetValue(flight, still))
		{
			Counters_SettleInFlight(client, flight);
		}
	}
	delete before;
}

/**
 * After the goal plugins loaded the player: say that points are held, like the
 * answer to the batch did, so a goal they reach is not announced a second time.
 */
void Held_Tell(int client)
{
	if (s_sTell[client][0] == '\0' || g_iLoadedPending[client] != 0 || !IsClientInGame(client))
	{
		return;
	}
	char eventId[EVENT_ID_LEN];
	strcopy(eventId, sizeof(eventId), s_sTell[client]);
	s_sTell[client][0] = '\0';
	LogMessage("Held points restored: %s", eventId);
	Call_StartForward(g_fwdEventResult);
	Call_PushString(eventId);
	Call_PushString("counters.delta");
	Call_PushString(g_sSteamId[client]);
	Call_PushCell(TitanEvent_Rejected);
	Call_PushString("BUDGET_HELD");
	Call_PushCell(0);
	Call_Finish();
}

void Held_Reset(int client)
{
	delete s_Listed[client];
	s_sTell[client][0] = '\0';
}
