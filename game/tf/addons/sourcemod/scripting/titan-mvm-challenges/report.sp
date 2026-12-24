// A completed challenge: chat + hint banner for the RED team (not for `normal`
// steps) and one `mvm.challenge.complete` for the RED players present (the
// website counts the campaign step and pays it). `!mvmc` lists the map's goals.

void Report_Init()
{
	RegConsoleCmd("sm_mvmc", Report_Command, "This map's bonus goals and how far the team is");
	RegConsoleCmd("sm_machallenges", Report_Command, "This map's bonus goals and how far the team is");
}

/** The running popfile matches the challenge's (30-wave missions count only on their own pop). */
bool Report_PopfileMatches(const char[] pattern)
{
	if (pattern[0] == '\0')
	{
		return true;
	}
	int res = FindEntityByClassname(-1, "tf_objective_resource");
	if (res == -1)
	{
		return false;
	}
	char pop[PLATFORM_MAX_PATH];
	GetEntPropString(res, Prop_Send, "m_iszMvMPopfileName", pop, sizeof(pop));
	return Sig_Glob(pattern, pop);
}

void Report_Complete(Challenge c)
{
	if (!Report_PopfileMatches(c.popfile))
	{
		LogMessage("%s/%s/%s done on another popfile; not counted", c.pack, c.mission, c.id);
		return;
	}
	LogMessage("Challenge complete: %s/%s/%s (%s) on %s", c.pack, c.mission, c.id, c.name, g_sMap);
	JSONArray players = new JSONArray();
	char steamId[24];
	for (int client = 1; client <= MaxClients; client++)
	{
		if (!Mvmc_IsRedHuman(client))
		{
			continue;
		}
		// A normal step shows as every campaign step does, to the players it is new for.
		if (!c.normal)
		{
			Titan_PrintPlain(client, "\x07FFD700%s\x01 %s: \x07A6E22E%s", c.win ? "Bonus win!" : "Bonus goal complete!", c.name, c.desc);
			Titan_FitHint(client, "bonus goal", "%s\n" ... FIT_NAME, c.win ? "Bonus win!" : "Bonus goal complete!", c.name);
		}
		if (g_bApi && TitanAPI_IsPlayerLoaded(client) && TitanAPI_GetSteamId64(client, steamId, sizeof(steamId)))
		{
			players.PushString(steamId);
		}
	}
	if (g_bApi && players.Length > 0)
	{
		JSONObject payload = new JSONObject();
		payload.SetString("pack", c.pack);
		payload.SetString("mission", c.mission);
		payload.SetString("challenge", c.id);
		payload.SetString("map", g_sMap);
		payload.Set("players", players);
		TitanAPI_Emit(0, TITAN_EV_MVM_CHALLENGE_COMPLETE, payload, TITAN_EV_MVM_CHALLENGE_COMPLETE_FLAGS);
		TitanAPI_RequestFlush(); // players wait for this reward: not with the next 5 s batch (#1516)
		delete payload;
	}
	delete players;
}

Action Report_Command(int client, int args)
{
	if (!g_bLoaded)
	{
		ReplyToCommand(client, "%sThis map has no bonus goals.", TITAN_TAG_PLAIN);
		return Plugin_Handled;
	}
	if (client == 0)
	{
		Report_Print(client);
		return Plugin_Handled;
	}
	Report_Menu(client);
	return Plugin_Handled;
}

/** The goals of this map; one of them prints its steps in chat, where a long text fits. */
void Report_Menu(int client)
{
	Menu menu = new Menu(Report_MenuHandler);
	Titan_MenuTitle(menu, "Bonus goals\nPick one to read its steps");
	Challenge c;
	char line[96], index[8];
	for (int i = 0; i < g_Challenges.Length; i++)
	{
		g_Challenges.GetArray(i, c);
		FormatEx(line, sizeof(line), "%s%s", c.done ? "[done] " : (c.failed ? "[failed] " : ""), c.name);
		IntToString(i, index, sizeof(index));
		menu.AddItem(index, line);
	}
	menu.Display(client, 30);
}

int Report_MenuHandler(Menu menu, MenuAction action, int client, int item)
{
	if (action == MenuAction_End)
	{
		delete menu;
	}
	else if (action == MenuAction_Select)
	{
		char index[8];
		menu.GetItem(item, index, sizeof(index));
		int i = StringToInt(index);
		if (i < g_Challenges.Length)
		{
			Challenge c;
			g_Challenges.GetArray(i, c);
			Titan_PrintPlain(client, "\x07FFD700%s%s\x01 %s", c.name, c.win ? " (bonus win):" : ":", c.desc);
			Report_Menu(client);
		}
	}
	return 0;
}

void Report_Print(int client)
{
	Challenge c;
	for (int i = 0; i < g_Challenges.Length; i++)
	{
		g_Challenges.GetArray(i, c);
		ReplyToCommand(client, "%s/%s/%s armed=%d failed=%d done=%d progress=%d", c.pack, c.mission, c.id, c.armed, c.failed, c.done, c.progress);
	}
}
