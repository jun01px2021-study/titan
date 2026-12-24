// titan-legends: the neutral legend is neutral in the server log and to other
// plugins (#1178). Its side changes with the fight (neutral-fight.sp), so
// TF2's own log lines ("killed", "kill assist", ...) showed it as RED or BLU
// and its kills and deaths read as teamkills. While its bot is in, every game
// log line that names it with a team tag says <Neutral> instead:
//   "TitanLegend0<5><BOT><Neutral>" killed "Player<3><[U:1:2]><Red>" with ...
// The native TitanLegends_IsNeutral lets team based stats (titan-economy)
// count it as everyone's enemy.

/* The rewritten line is being logged: it passes the hook as it is. */
static bool s_bNeutralLogRelog;

void NeutralLog_Init()
{
	AddGameLogHook(NeutralLog_OnGameLog);
}

void NeutralLog_RegisterNatives()
{
	CreateNative("TitanLegends_IsNeutral", Native_IsNeutral);
}

/** `client` is the bot of a neutral legend or a guest robot: out, coming, or just killed (its bot stays a second). */
bool NeutralLog_IsLegendBot(int client)
{
	if (client < 1 || client > MaxClients || !IsClientInGame(client) || !IsFakeClient(client))
	{
		return false;
	}
	return Neutral_IsNeutral(client) || Guest_IsBot(client) || Neutral_IsLegendBot(GetClientUserId(client));
}

public any Native_IsNeutral(Handle plugin, int numParams)
{
	int client = GetNativeCell(1);
	return NeutralLog_IsLegendBot(client) || NeutralPlayer_Is(client);
}

public Action NeutralLog_OnGameLog(const char[] message)
{
	if (s_bNeutralLogRelog || g_bRobotServer || StrContains(message, "<BOT><") == -1)
	{
		return Plugin_Continue;
	}
	char line[1024];
	if (strcopy(line, sizeof(line), message) >= sizeof(line) - 16)
	{
		return Plugin_Continue; // too long to rewrite whole
	}
	bool changed = false;
	for (int client = 1; client <= MaxClients; client++)
	{
		if (NeutralLog_IsLegendBot(client) && NeutralLog_Mark(line, sizeof(line), GetClientUserId(client)))
		{
			changed = true;
		}
	}
	if (!changed)
	{
		return Plugin_Continue;
	}
	int len = strlen(line);
	if (len > 0 && line[len - 1] == '\n')
	{
		line[len - 1] = '\0'; // LogToGame adds it back
	}
	s_bNeutralLogRelog = true;
	LogToGame("%s", line);
	s_bNeutralLogRelog = false;
	return Plugin_Handled;
}

/** Each `<userid><BOT><Red>` or `<Blue>` tag of the bot in `line` becomes `<Neutral>`; true when one did. */
static bool NeutralLog_Mark(char[] line, int maxlen, int userid)
{
	char tag[32], team[16], rest[1024];
	int tagLen = FormatEx(tag, sizeof(tag), "<%d><BOT><", userid);
	bool changed = false;
	int from = 0;
	for (int guard = 0; guard < 4; guard++)
	{
		int at = StrContains(line[from], tag);
		if (at == -1)
		{
			break;
		}
		int start = from + at + tagLen;
		int end = FindCharInString(line[start], '>');
		if (end == -1 || end >= sizeof(team))
		{
			break;
		}
		strcopy(team, end + 1, line[start]);
		from = start;
		if (!StrEqual(team, "Red") && !StrEqual(team, "Blue"))
		{
			continue;
		}
		strcopy(rest, sizeof(rest), line[start + end]);
		line[start] = '\0';
		StrCat(line, maxlen, "Neutral");
		StrCat(line, maxlen, rest);
		changed = true;
	}
	return changed;
}
