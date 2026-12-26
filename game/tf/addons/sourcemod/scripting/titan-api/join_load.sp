// titan-api: whether a joining player got into the game, and after how long
// (titantf/titan#2091). Kept per session in kv, so a map change or a plugin
// reload during the loading does not lose it, and sent with session.end.
//
// The value: "-1" still loading, "0" in the game when the session began (the
// load time is not known), else the seconds from connecting to being in it.

#define JOIN_LOAD_MAX_S 86400

static void JoinLoad_Key(const char[] sessionId, char[] key, int maxlen)
{
	Format(key, maxlen, "join:%s", sessionId);
}

/** The session of `client` begins. */
void JoinLoad_Start(int client, const char[] sessionId)
{
	char key[EVENT_ID_LEN + 8];
	JoinLoad_Key(sessionId, key, sizeof(key));
	Store_KvSet(key, IsClientInGame(client) ? "0" : "-1");
}

/** `client` is in the game: after a map change this is not the first time. */
void JoinLoad_PutInServer(int client)
{
	if (!Players_HasSession(client))
	{
		return;
	}
	char key[EVENT_ID_LEN + 8], value[16];
	JoinLoad_Key(g_sSessionId[client], key, sizeof(key));
	if (!Store_KvGet(key, value, sizeof(value)) || !StrEqual(value, "-1"))
	{
		return;
	}
	int seconds = TitanAPI_NowInternal() - g_iSessionStart[client];
	if (seconds < 1)
	{
		seconds = 1;
	}
	else if (seconds > JOIN_LOAD_MAX_S)
	{
		seconds = JOIN_LOAD_MAX_S;
	}
	IntToString(seconds, value, sizeof(value));
	Store_KvSet(key, value);
}

/** Adds what is known to a session.end payload. A session from before this was recorded adds nothing. */
void JoinLoad_AddTo(JSONObject payload, const char[] sessionId)
{
	char key[EVENT_ID_LEN + 8], value[16];
	JoinLoad_Key(sessionId, key, sizeof(key));
	if (!Store_KvGet(key, value, sizeof(value)))
	{
		return;
	}
	int seconds = StringToInt(value);
	payload.SetBool("entered", seconds >= 0);
	if (seconds > 0)
	{
		payload.SetInt("loadSeconds", seconds);
	}
}

/** The session has ended. The exact key: a prefix would take other sessions with it. */
void JoinLoad_Forget(const char[] sessionId)
{
	char key[EVENT_ID_LEN + 8];
	JoinLoad_Key(sessionId, key, sizeof(key));
	DBStatement stmt = Store_Prepare("DELETE FROM kv WHERE k = ?");
	if (stmt == null)
	{
		return;
	}
	SQL_BindParamString(stmt, 0, key, false);
	Store_Exec(stmt);
	delete stmt;
}
