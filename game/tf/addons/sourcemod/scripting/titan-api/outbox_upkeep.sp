// titan-api: outbox housekeeping (§4.1): deadlines, compaction above the cap, health and clock resets.

static char s_MergedPayload[PAYLOAD_BUF];

/** Never-sent immediate rows past their deadline → Expired; never-sent non-value rows past max_age → Dropped. */
void Outbox_ExpireUnsent()
{
	int now = TitanAPI_NowInternal();
	DBStatement stmt = Store_Prepare("SELECT seq, type, steamid, deadline_at FROM outbox WHERE attempts = 0 AND ((deadline_at > 0 AND deadline_at < ?) OR (class != 'value' AND occurred_at + max_age < ?)) ORDER BY seq LIMIT 200");
	if (stmt == null)
	{
		return;
	}
	SQL_BindParamInt(stmt, 0, now);
	SQL_BindParamInt(stmt, 1, now);
	ArrayList seqs = new ArrayList();
	ArrayList types = new ArrayList(ByteCountToCells(TYPE_LEN));
	ArrayList steamids = new ArrayList(ByteCountToCells(STEAMID_LEN));
	ArrayList expired = new ArrayList();
	if (Store_Exec(stmt))
	{
		char type[TYPE_LEN], steamid[STEAMID_LEN];
		while (SQL_FetchRow(stmt))
		{
			seqs.Push(SQL_FetchInt(stmt, 0));
			SQL_FetchString(stmt, 1, type, sizeof(type));
			SQL_FetchString(stmt, 2, steamid, sizeof(steamid));
			types.PushString(type);
			steamids.PushString(steamid);
			int deadline = SQL_FetchInt(stmt, 3);
			expired.Push(deadline > 0 && deadline < now);
		}
	}
	delete stmt;
	char eventId[EVENT_ID_LEN], type[TYPE_LEN], steamid[STEAMID_LEN];
	for (int i = 0; i < seqs.Length; i++)
	{
		int seq = seqs.Get(i);
		bool isExpired = expired.Get(i);
		Outbox_DropUnsent(seq, isExpired ? "expired" : "dropped", isExpired ? "DEADLINE" : "MAX_AGE");
		MakeEventId(seq, eventId, sizeof(eventId));
		types.GetString(i, type, sizeof(type));
		steamids.GetString(i, steamid, sizeof(steamid));
		Results_Dispatch(eventId, type, steamid, isExpired ? TitanEvent_Expired : TitanEvent_Dropped,
			isExpired ? "DEADLINE" : "MAX_AGE", null);
	}
	delete seqs;
	delete types;
	delete steamids;
	delete expired;
}

/**
 * While not Online (Degraded, Misconfigured, Starting) and above 10 000 rows:
 * merge each session's NEVER-SENT counters.delta rows into its NEWEST one
 * (deltas summed per key, from = min, to = max; the newest row's occurredAt
 * covers every merged window, so the server credits the whole span); then,
 * only if still above the cap, drop never-sent social and settings rows
 * (§4.1). Rows that may have reached the server are never touched.
 */
void Outbox_Compact()
{
	if (g_iOutboxCount <= OUTBOX_COMPACT_ABOVE || g_State == TitanApi_Online)
	{
		return;
	}
	static int s_LastBacklogLog;
	if (GetTime() - s_LastBacklogLog >= 300)
	{
		s_LastBacklogLog = GetTime();
		LogError("%s outbox backlog: %d rows queued while the API is not online (see sm_titanapi_status)", PLUGIN_TAG, g_iOutboxCount);
	}
	DBStatement stmt = Store_Prepare("SELECT steamid, session_id FROM outbox WHERE type = 'counters.delta' AND attempts = 0 GROUP BY steamid, session_id HAVING COUNT(*) > 1 LIMIT 50");
	if (stmt == null)
	{
		return;
	}
	ArrayList players = new ArrayList(ByteCountToCells(STEAMID_LEN));
	ArrayList sessions = new ArrayList(ByteCountToCells(EVENT_ID_LEN));
	if (Store_Exec(stmt))
	{
		char steamid[STEAMID_LEN], session[EVENT_ID_LEN];
		while (SQL_FetchRow(stmt))
		{
			SQL_FetchString(stmt, 0, steamid, sizeof(steamid));
			SQL_FetchString(stmt, 1, session, sizeof(session));
			players.PushString(steamid);
			sessions.PushString(session);
		}
	}
	delete stmt;
	char steamid[STEAMID_LEN], session[EVENT_ID_LEN];
	for (int i = 0; i < players.Length; i++)
	{
		players.GetString(i, steamid, sizeof(steamid));
		sessions.GetString(i, session, sizeof(session));
		Outbox_MergeCounters(steamid, session);
	}
	delete players;
	delete sessions;

	if (g_iOutboxCount > OUTBOX_MAX_ROWS)
	{
		Outbox_DropClass("social", g_iOutboxCount - OUTBOX_MAX_ROWS);
	}
	if (g_iOutboxCount > OUTBOX_MAX_ROWS)
	{
		Outbox_DropClass("settings", g_iOutboxCount - OUTBOX_MAX_ROWS);
	}
}

static void Outbox_MergeCounters(const char[] steamid, const char[] session)
{
	DBStatement stmt = Store_Prepare("SELECT seq, payload FROM outbox WHERE type = 'counters.delta' AND attempts = 0 AND steamid = ? AND session_id = ? ORDER BY seq DESC LIMIT 200");
	if (stmt == null)
	{
		return;
	}
	SQL_BindParamString(stmt, 0, steamid, false);
	SQL_BindParamString(stmt, 1, session, false);
	StringMap sums = new StringMap();
	ArrayList keys = new ArrayList(ByteCountToCells(KEY_LEN));
	ArrayList merged = new ArrayList();
	int keep = 0, from = 0, to = 0;
	if (Store_Exec(stmt))
	{
		char key[KEY_LEN];
		while (SQL_FetchRow(stmt))
		{
			int seq = SQL_FetchInt(stmt, 0);
			SQL_FetchString(stmt, 1, s_MergedPayload, sizeof(s_MergedPayload));
			JSONObject p = JSONObject.FromString(s_MergedPayload);
			if (p == null)
			{
				continue;
			}
			JSONArray list = view_as<JSONArray>(p.Get("counters"));
			if (list != null)
			{
				for (int j = 0; j < list.Length; j++)
				{
					JSONObject entry = view_as<JSONObject>(list.Get(j));
					if (entry == null)
					{
						continue;
					}
					entry.GetString("key", key, sizeof(key));
					int sum;
					if (!sums.GetValue(key, sum))
					{
						keys.PushString(key);
					}
					sums.SetValue(key, sum + entry.GetInt("delta"));
					delete entry;
				}
				delete list;
			}
			int f = p.GetInt("from"), t = p.GetInt("to");
			delete p;
			if (keep == 0)
			{
				keep = seq;
				from = f;
				to = t;
			}
			else
			{
				merged.Push(seq);
				if (f < from) { from = f; }
				if (t > to) { to = t; }
			}
		}
	}
	delete stmt;
	if (keep != 0 && merged.Length > 0 && keys.Length <= 200)
	{
		JSONObject payload = new JSONObject();
		JSONArray list = new JSONArray();
		char key[KEY_LEN];
		for (int i = 0; i < keys.Length; i++)
		{
			keys.GetString(i, key, sizeof(key));
			int sum;
			sums.GetValue(key, sum);
			if (sum == 0)
			{
				continue;
			}
			JSONObject entry = new JSONObject();
			entry.SetString("key", key);
			entry.SetInt("delta", sum);
			list.Push(entry);
			delete entry;
		}
		payload.Set("counters", list);
		delete list;
		payload.SetInt("from", from);
		payload.SetInt("to", to);
		if (payload.ToString(s_MergedPayload, sizeof(s_MergedPayload), JSON_COMPACT | JSON_SORT_KEYS) && strlen(s_MergedPayload) <= MAX_PAYLOAD_BYTES)
		{
			Store_Begin();
			DBStatement upd = Store_Prepare("UPDATE outbox SET payload = ? WHERE seq = ? AND attempts = 0");
			if (upd != null)
			{
				SQL_BindParamString(upd, 0, s_MergedPayload, false);
				SQL_BindParamInt(upd, 1, keep);
				Store_Exec(upd);
				delete upd;
			}
			for (int i = 0; i < merged.Length; i++)
			{
				Outbox_DropUnsent(merged.Get(i), "merged", "COMPACTED");
			}
			if (Store_Commit())
			{
				// The merged rows' deltas now travel in the kept row: move their
				// in-flight amounts under its seq, so its result settles them
				// (TitanAPI_GetPendingCounter would stay inflated otherwise).
				int client = Players_FindBySteamId(steamid);
				if (client > 0)
				{
					for (int i = 0; i < merged.Length; i++)
					{
						Counters_MoveInFlight(client, merged.Get(i), keep);
					}
				}
			}
		}
		delete payload;
	}
	delete sums;
	delete keys;
	delete merged;
}

static void Outbox_DropClass(const char[] cls, int count)
{
	DBStatement stmt = Store_Prepare("SELECT seq, type, steamid FROM outbox WHERE attempts = 0 AND class = ? ORDER BY seq LIMIT ?");
	if (stmt == null)
	{
		return;
	}
	SQL_BindParamString(stmt, 0, cls, false);
	SQL_BindParamInt(stmt, 1, count > 5000 ? 5000 : count);
	ArrayList seqs = new ArrayList();
	ArrayList types = new ArrayList(ByteCountToCells(TYPE_LEN));
	ArrayList steamids = new ArrayList(ByteCountToCells(STEAMID_LEN));
	if (Store_Exec(stmt))
	{
		char type[TYPE_LEN], steamid[STEAMID_LEN];
		while (SQL_FetchRow(stmt))
		{
			seqs.Push(SQL_FetchInt(stmt, 0));
			SQL_FetchString(stmt, 1, type, sizeof(type));
			SQL_FetchString(stmt, 2, steamid, sizeof(steamid));
			types.PushString(type);
			steamids.PushString(steamid);
		}
	}
	delete stmt;
	char eventId[EVENT_ID_LEN], type[TYPE_LEN], steamid[STEAMID_LEN];
	for (int i = 0; i < seqs.Length; i++)
	{
		int seq = seqs.Get(i);
		Outbox_DropUnsent(seq, "dropped", "OVERFLOW");
		MakeEventId(seq, eventId, sizeof(eventId));
		types.GetString(i, type, sizeof(type));
		steamids.GetString(i, steamid, sizeof(steamid));
		Results_Dispatch(eventId, type, steamid, TitanEvent_Dropped, "OVERFLOW", null);
	}
	delete seqs;
	delete types;
	delete steamids;
}

/**
 * Outbox health for the server heartbeat (TitanAPI_GetOutboxStats): rows
 * waiting, age of the oldest one and rows DROPPED locally in the last 24 h
 * (max age, overflow, recovered counters without a session): events that
 * never reached the server. Server answers (rejected/expired) and merged
 * counter rows are not losses and are not counted.
 */
void Outbox_Stats(int &depth, int &oldestAgeS, int &deadLetter24h)
{
	depth = g_iOutboxCount;
	int oldest = Store_QueryInt("SELECT IFNULL(MIN(occurred_at), 0) FROM outbox");
	oldestAgeS = oldest > 0 ? TitanAPI_NowInternal() - oldest : 0;
	if (oldestAgeS < 0)
	{
		oldestAgeS = 0;
	}
	DBStatement stmt = Store_Prepare("SELECT COUNT(*) FROM dead_letter WHERE at >= ? AND status = 'dropped'");
	deadLetter24h = 0;
	if (stmt != null)
	{
		SQL_BindParamInt(stmt, 0, GetTime() - 86400);
		if (Store_Exec(stmt) && SQL_FetchRow(stmt))
		{
			deadLetter24h = SQL_FetchInt(stmt, 0);
		}
		delete stmt;
	}
}

void Outbox_RefreshCount()
{
	g_iOutboxCount = Store_QueryInt("SELECT COUNT(*) FROM outbox");
}

/**
 * After a clock reset: never-sent rows stamped beyond `serverTime + slack`.
 * Immediate ones expire locally (an action must never apply long after the
 * click); the others are re-stamped to `serverTime`. Sent rows are never
 * touched (their id may already be stored with that body).
 */
void Outbox_RestampFuture(int serverTime, int slack)
{
	DBStatement stmt = Store_Prepare("SELECT seq, type, steamid FROM outbox WHERE attempts = 0 AND deadline_at > 0 AND occurred_at > ? ORDER BY seq LIMIT 500");
	if (stmt == null)
	{
		return;
	}
	SQL_BindParamInt(stmt, 0, serverTime + slack);
	ArrayList seqs = new ArrayList();
	ArrayList types = new ArrayList(ByteCountToCells(TYPE_LEN));
	ArrayList steamids = new ArrayList(ByteCountToCells(STEAMID_LEN));
	char type[TYPE_LEN], steamid[STEAMID_LEN], eventId[EVENT_ID_LEN];
	if (Store_Exec(stmt))
	{
		while (SQL_FetchRow(stmt))
		{
			seqs.Push(SQL_FetchInt(stmt, 0));
			SQL_FetchString(stmt, 1, type, sizeof(type));
			SQL_FetchString(stmt, 2, steamid, sizeof(steamid));
			types.PushString(type);
			steamids.PushString(steamid);
		}
	}
	delete stmt;
	for (int i = 0; i < seqs.Length; i++)
	{
		int seq = seqs.Get(i);
		Outbox_DropUnsent(seq, "expired", "CLOCK_SKEW");
		MakeEventId(seq, eventId, sizeof(eventId));
		types.GetString(i, type, sizeof(type));
		steamids.GetString(i, steamid, sizeof(steamid));
		Results_Dispatch(eventId, type, steamid, TitanEvent_Expired, "CLOCK_SKEW", null);
	}
	delete seqs;
	delete types;
	delete steamids;
	Store_Begin();
	stmt = Store_Prepare("UPDATE outbox SET occurred_at = ? WHERE attempts = 0 AND deadline_at = 0 AND occurred_at > ?");
	if (stmt != null)
	{
		SQL_BindParamInt(stmt, 0, serverTime);
		SQL_BindParamInt(stmt, 1, serverTime + slack);
		Store_Exec(stmt);
		delete stmt;
	}
	// Backoffs scheduled on the frozen clock would never come due.
	stmt = Store_Prepare("UPDATE player_chain SET next_try_at = ? WHERE next_try_at > ?");
	if (stmt != null)
	{
		SQL_BindParamInt(stmt, 0, serverTime);
		SQL_BindParamInt(stmt, 1, serverTime + slack);
		Store_Exec(stmt);
		delete stmt;
	}
	Store_Commit();
}
