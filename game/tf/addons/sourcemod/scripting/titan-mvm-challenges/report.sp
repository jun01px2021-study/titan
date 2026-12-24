// A completed challenge: chat + hint banner for the RED team (not for `normal`
// steps) and one `mvm.challenge.complete` for the RED players present (the
// website counts the campaign step and pays it). `!mvmc` lists the map's goals.

void Report_Init()
{
	RegConsoleCmd("sm_mvmc", Report_Command, "This MvM map's bonus goals and how far the team is");
	RegConsoleCmd("sm_machallenges", Report_Command, "This MvM map's bonus goals and how far the team is");
}

/** The running popfile matches the challenge's (30-wave missions count only on their own pop). */
bool Report_PopfileMatches(const char[] pattern)
{
	if (pattern[0] == '\0')
	{
		return true;
	}
	char pop[PLATFORM_MAX_PATH];
	return Mvmc_Popfile(pop, sizeof(pop)) && Sig_Glob(pattern, pop);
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

/** The goals of this mission and how far each is; one of them prints its steps in chat, where a long text fits. `first`: a row of the page to open (#1915). */
void Report_Menu(int client, int first = 0)
{
	Menu menu = new Menu(Report_MenuHandler);
	Titan_MenuTitle(menu, "Bonus goals\nPick one to read its steps");
	Challenge c;
	char line[96], index[8], progress[24], name[96], state[12];
	for (int i = 0; i < g_Challenges.Length; i++)
	{
		g_Challenges.GetArray(i, c);
		if (!Report_PopfileMatches(c.popfile))
		{
			continue;
		}
		Report_Progress(c, progress, sizeof(progress));
		strcopy(state, sizeof(state), c.done ? "[done] " : (c.failed ? "[failed] " : ""));
		TitanMenu_Fit(name, sizeof(name), c.name, TITAN_MENU_WIDTH - strlen(state) - strlen(progress));
		FormatEx(line, sizeof(line), "%s%s%s", state, name, progress);
		IntToString(i, index, sizeof(index));
		menu.AddItem(index, line);
	}
	if (menu.ItemCount == 0)
	{
		delete menu;
		Titan_PrintPlain(client, "This mission has no bonus goals.");
		return;
	}
	menu.DisplayAt(client, first < menu.ItemCount ? first : 0, MENU_TIME_FOREVER);
}

/** How far a goal that counts up is, " (120/300)"; empty for every other goal. */
void Report_Progress(Challenge c, char[] text, int maxlen)
{
	text[0] = '\0';
	int needed = c.streak > 0 ? c.streak : c.count;
	if (needed > 1 && !c.done && !c.failed && !c.everyone && c.activators == 0)
	{
		FormatEx(text, maxlen, " (%d/%d)", c.progress < needed ? c.progress : needed, needed);
	}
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
			Report_Menu(client, menu.Selection);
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
