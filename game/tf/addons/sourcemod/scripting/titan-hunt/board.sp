// titan-hunt: what the website says. `GET /hunt?map=` answers with the card
// that is hidden on this server, or none, and the news of the last minutes.

static bool s_Asking;
static float s_AskedAt;
static float s_AnswerAt;
static int s_Map;                  // an answer about the last map places nothing here
static bool s_Known;               // the news from before this plugin started are not printed again

/** Ask while someone is here to see it, or a card is out. */
void Board_Poll()
{
	float now = GetEngineTime();
	if (g_Out && now - s_AnswerAt > HUNT_SILENT_SECONDS)
	{
		LogMessage("[hunt] No answer of the website for %.0f seconds: %s is off the map", now - s_AnswerAt, g_CardName);
		Card_Remove();
	}
	if (!g_bApi || !TitanAPI_IsOnline() || (s_Asking && now - s_AskedAt < HUNT_POLL_LIMIT)
		|| (!g_Out && Titan_CountPlayers() == 0))
	{
		return;
	}
	s_Asking = true;
	s_AskedAt = now;
	char map[PLATFORM_MAX_PATH];
	GetCurrentMap(map, sizeof(map));
	StringMap query = new StringMap();
	query.SetString("map", map);
	TitanAPI_Get("/hunt", query, Board_OnAnswer, s_Map);
	delete query;
}

public void Board_OnAnswer(int httpStatus, JSON body, const char[] error, any data)
{
	s_Asking = false;
	if (httpStatus != 200 || body == null)
	{
		return;
	}
	JSONObject state = view_as<JSONObject>(body);
	Board_News(state);
	if (data != s_Map)
	{
		return;
	}
	s_AnswerAt = GetEngineTime();
	if (!state.HasKey("card") || state.IsNull("card"))
	{
		Card_Remove();
		return;
	}
	JSONObject card = view_as<JSONObject>(state.Get("card"));
	char placement[HUNT_PLACEMENT_LEN], name[HUNT_NAME_LEN];
	card.GetString("placement", placement, sizeof(placement));
	card.GetString("name", name, sizeof(name));
	TitanAPI_SanitizeRemoteText(name, sizeof(name));
	int number = card.GetInt("card");
	delete card;
	Card_Set(number, placement, name);
}

/** One chat line per news, on every server: a card is out, someone found it, someone won. */
static void Board_News(JSONObject state)
{
	if (!state.HasKey("news") || state.IsNull("news"))
	{
		return;
	}
	JSONArray news = view_as<JSONArray>(state.Get("news"));
	char id[HUNT_NEWS_ID_LEN], text[254];
	int count = news.Length;
	for (int i = 0; i < count; i++)
	{
		JSONObject line = view_as<JSONObject>(news.Get(i));
		line.GetString("id", id, sizeof(id));
		line.GetString("text", text, sizeof(text));
		delete line;
		if (Hunt_NewsSee(id) && s_Known)
		{
			Titan_PrintRemote(0, TITAN_COLOR_GOLD ... "The Hunt: ", text);
		}
	}
	delete news;
	s_Known = true;
}

void Board_MapEnd()
{
	s_Map++;
}
