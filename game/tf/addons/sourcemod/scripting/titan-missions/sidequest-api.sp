// titan-missions: side quest events (#865). `sidequests.start` lists the
// running quest on the website contracts page; `sidequests.complete` ends it
// and, when won, the SERVER pays every contributor (capped and rate-limited
// there) and sends each one a private `sidequests.rewarded` notice. A race
// (#941) starts as team "both" and ends as the winning team, or "both" when
// it fails.

bool g_bSqPaying; // the last end sent was a win

/** "red" or "blue", "both" for a race nobody has won and for a co-op boss quest (#1274). */
static void SideQuestApi_Team(bool won, char[] out, int maxlen)
{
	if (g_bSqCoop || (g_bSqRace && !won))
	{
		strcopy(out, maxlen, "both");
		return;
	}
	Mission_TeamName(g_iSqTeam, out, maxlen);
}

void SideQuestApi_Start()
{
	char team[8];
	SideQuestApi_Team(false, team, sizeof(team));
	JSONObject payload = new JSONObject();
	payload.SetString("runKey", g_sSqRunKey);
	payload.SetString("kind", g_sSqKindIds[g_iSqKind]);
	payload.SetString("team", team);
	payload.SetString("goal", g_sSqGoal);
	payload.SetInt("startedAt", g_iSqStartedAt);
	payload.SetInt("endsAt", g_iSqStartedAt + g_iSqSeconds);
	TitanAPI_Emit(0, TITAN_EV_SIDEQUESTS_START, payload, TITAN_EV_SIDEQUESTS_START_FLAGS);
	delete payload;
}

/** The end: `contributors` (clients) get `xp` each when `won`. */
void SideQuestApi_Complete(bool won, const int[] contributors, int count)
{
	char team[8];
	char steamId[24];
	SideQuestApi_Team(won, team, sizeof(team));
	JSONObject payload = new JSONObject();
	JSONArray ids = new JSONArray();
	for (int i = 0; i < count; i++)
	{
		if (TitanAPI_GetSteamId64(contributors[i], steamId, sizeof(steamId)))
		{
			ids.PushString(steamId);
		}
	}
	payload.SetString("runKey", g_sSqRunKey);
	payload.SetString("kind", g_sSqKindIds[g_iSqKind]);
	payload.SetString("team", team);
	payload.SetString("outcome", won ? "won" : "failed");
	payload.SetInt("startedAt", g_iSqStartedAt);
	payload.SetInt("xp", won ? SideQuest_KindXp(g_iSqKind) : 0);
	payload.Set("contributors", ids);
	g_bSqPaying = won;
	TitanAPI_Emit(0, TITAN_EV_SIDEQUESTS_COMPLETE, payload, TITAN_EV_SIDEQUESTS_COMPLETE_FLAGS);
	delete ids;
	delete payload;
}

/** A start or an end the API refused: the server log says why (the match goes on). */
void SideQuestApi_OnResult(const char[] type, TitanEventStatus status, const char[] code)
{
	if (status == TitanEvent_Rejected || status == TitanEvent_Expired)
	{
		LogMessage("%s refused: %s", type, code);
		if (g_bSqPaying && StrEqual(type, TITAN_EV_SIDEQUESTS_COMPLETE))
		{
			Titan_PrintPlainAll("Team contract rewards could not be granted this time.");
		}
	}
}
