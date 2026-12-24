// titan-api: picks the rows that are ready and sends them as one batch (§4.3). The answer: sync.sp.

static char s_RowPayload[PAYLOAD_BUF];

// A chain is ready when its backoff passed. A NEVER-SENT immediate row skips the
// backoff once (after the send it is a normal row), so Retry-After and backoff hold
// for every chain that keeps retrying. Both lookups are index-only (outbox_chain_ready).
static const char READY_WHERE[] = "(c.next_try_at IS NULL OR c.next_try_at <= ? OR EXISTS (SELECT 1 FROM outbox i WHERE i.chain = o.chain AND i.immediate = 1 AND i.attempts = 0))";

/** Flush when: a fresh immediate row is ready, ≥ 25 rows are ready, the oldest is ≥ 5 s old, or forced. */
void Sync_TryFlush(bool force)
{
	if (g_bInFlight || g_State != TitanApi_Online || !Config_IsUsable())
	{
		return;
	}
	char sql[512];
	Format(sql, sizeof(sql), "SELECT COUNT(*), IFNULL(MIN(o.occurred_at), 0), IFNULL(MAX(o.immediate * (o.attempts = 0)), 0) FROM outbox o LEFT JOIN player_chain c ON c.steamid = o.chain WHERE %s", READY_WHERE);
	DBStatement stmt = Store_Prepare(sql);
	if (stmt == null)
	{
		return;
	}
	int now = TitanAPI_NowInternal();
	SQL_BindParamInt(stmt, 0, now);
	int ready = 0, oldest = 0, immediate = 0;
	if (Store_Exec(stmt) && SQL_FetchRow(stmt))
	{
		ready = SQL_FetchInt(stmt, 0);
		oldest = SQL_FetchInt(stmt, 1);
		immediate = SQL_FetchInt(stmt, 2);
	}
	delete stmt;
	if (ready == 0)
	{
		g_bFlushRequested = false;
		g_bUrgent = false;
		return;
	}
	if (force || g_bUrgent || g_bFlushRequested || immediate > 0 || ready >= FLUSH_READY_ROWS
		|| now - oldest >= g_iFlushIntervalSec)
	{
		// A player's action travels without the backlog of the others (counters, chat):
		// the server answers a small batch sooner. Every other batch is a full one, so
		// the backlog never starves.
		static bool s_LastUrgentOnly;
		bool urgentOnly = immediate > 0 && !force && !s_LastUrgentOnly;
		s_LastUrgentOnly = urgentOnly;
		if (!urgentOnly)
		{
			g_bFlushRequested = false;
		}
		g_bUrgent = false;
		Sync_SendBatch(urgentOnly);
	}
}

/** `urgentOnly`: only the chains with an immediate row (their earlier rows come along, in order). */
static void Sync_SendBatch(bool urgentOnly)
{
	char sql[1024];
	Format(sql, sizeof(sql),
		"SELECT o.seq, o.type, o.steamid, o.session_id, o.prev_seq, o.payload, o.occurred_at, o.v, length(o.payload) FROM outbox o LEFT JOIN player_chain c ON c.steamid = o.chain WHERE %s%s ORDER BY EXISTS (SELECT 1 FROM outbox i WHERE i.chain = o.chain AND i.immediate = 1 AND i.attempts = 0) DESC, o.seq ASC LIMIT ?",
		READY_WHERE, urgentOnly ? " AND EXISTS (SELECT 1 FROM outbox i WHERE i.chain = o.chain AND i.immediate = 1)" : "");
	DBStatement stmt = Store_Prepare(sql);
	if (stmt == null)
	{
		return;
	}
	SQL_BindParamInt(stmt, 0, TitanAPI_NowInternal());
	SQL_BindParamInt(stmt, 1, g_iMaxBatch);

	JSONArray events = new JSONArray();
	g_InFlightSeqs.Clear();
	g_bLastBatchFull = false;
	int bytes = 0;
	char type[TYPE_LEN], steamid[STEAMID_LEN], session[EVENT_ID_LEN], eventId[EVENT_ID_LEN];
	if (Store_Exec(stmt))
	{
		while (SQL_FetchRow(stmt))
		{
			int size = SQL_FetchInt(stmt, 8) + ROW_OVERHEAD_BYTES;
			if (g_InFlightSeqs.Length > 0 && bytes + size > MAX_BATCH_BYTES)
			{
				g_bLastBatchFull = true;
				break;
			}
			int seq = SQL_FetchInt(stmt, 0);
			SQL_FetchString(stmt, 1, type, sizeof(type));
			SQL_FetchString(stmt, 2, steamid, sizeof(steamid));
			SQL_FetchString(stmt, 3, session, sizeof(session));
			int prev = SQL_FetchInt(stmt, 4);
			SQL_FetchString(stmt, 5, s_RowPayload, sizeof(s_RowPayload));
			int occurredAt = SQL_FetchInt(stmt, 6);
			int v = SQL_FetchInt(stmt, 7);

			JSONObject payload = JSONObject.FromString(s_RowPayload);
			if (payload == null)
			{
				continue;
			}
			JSONObject ev = new JSONObject();
			MakeEventId(seq, eventId, sizeof(eventId));
			ev.SetString("id", eventId);
			ev.SetInt("seq", seq);
			if (prev > 0)
			{
				ev.SetInt("prevSeq", prev);
			}
			else
			{
				ev.SetNull("prevSeq");
			}
			if (session[0] != '\0')
			{
				ev.SetString("sessionId", session);
			}
			else
			{
				ev.SetNull("sessionId");
			}
			ev.SetString("type", type);
			if (steamid[0] != '\0')
			{
				ev.SetString("steamId", steamid);
			}
			else
			{
				ev.SetNull("steamId");
			}
			ev.SetInt("occurredAt", occurredAt);
			ev.SetInt("v", v < 1 ? 1 : v);
			ev.Set("payload", payload);
			delete payload; // ripext adds a reference; we still own ours (§4.7)
			events.Push(ev);
			delete ev;
			g_InFlightSeqs.Push(seq);
			bytes += size;
		}
	}
	delete stmt;
	if (g_InFlightSeqs.Length == 0)
	{
		delete events;
		return;
	}
	if (g_InFlightSeqs.Length >= g_iMaxBatch)
	{
		g_bLastBatchFull = true;
	}

	// Mark the rows as (possibly) sent: they may no longer be compacted, re-stamped or dropped.
	Store_Begin();
	DBStatement mark = Store_Prepare("UPDATE outbox SET attempts = attempts + 1 WHERE seq = ?");
	if (mark != null)
	{
		for (int i = 0; i < g_InFlightSeqs.Length; i++)
		{
			SQL_BindParamInt(mark, 0, g_InFlightSeqs.Get(i));
			Store_Exec(mark);
			Wait_OnSent(g_InFlightSeqs.Get(i));
		}
		delete mark;
	}
	Store_Commit();

	JSONObject server = new JSONObject();
	server.SetString("installId", g_sInstallId);
	server.SetString("bootId", g_sBootId);
	server.SetString("pluginVersion", TITAN_VERSION);
	server.SetString("map", g_sMap);
	JSONObject body = new JSONObject();
	body.Set("server", server);
	body.Set("events", events);
	delete server;
	delete events;

	char url[URL_LEN];
	Config_Url("/events:batch", url, sizeof(url));
	HTTPRequest request = new HTTPRequest(url);
	Config_Authorize(request);
	g_iInFlightTimeout = Sync_Timeout();
	request.Timeout = g_iInFlightTimeout;
	g_bInFlight = true;
	g_iInFlightSince = GetTime();
	request.Post(body, OnBatchResponse, ++g_iRequestSerial);
	delete body;
}
