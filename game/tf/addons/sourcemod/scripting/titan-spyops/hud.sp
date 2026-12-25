// titan-spyops: the lines near the top of the screen, once a second (heights: docs/game/HUD.md).

static Handle s_hHud;

void Hud_Start()
{
	if (s_hHud == null)
	{
		s_hHud = CreateHudSynchronizer();
	}
}

void Hud_Stop()
{
	if (s_hHud == null)
	{
		return;
	}
	for (int i = 1; i <= MaxClients; i++)
	{
		if (Spy_IsPerson(i))
		{
			ClearSyncHud(i, s_hHud);
		}
	}
	delete s_hHud;
}

void Hud_Draw()
{
	char clock[16], task[128];
	Rules_Clock(g_iTimeLeft, clock, sizeof(clock));
	for (int i = 1; i <= MaxClients; i++)
	{
		if (!Spy_IsPerson(i))
		{
			continue;
		}
		if (g_Phase == SpyPhase_Count)
		{
			FormatEx(task, sizeof(task), "Starts in %d", g_iTimeLeft);
		}
		else
		{
			Hud_Task(Spy_Team(i), task, sizeof(task));
		}
		SetHudTextParams(-1.0, TITAN_HUD_TOP_Y, 1.2, 224, 218, 102, 255, 0, 0.0, 0.0, 0.0);
		if (g_Phase == SpyPhase_Count)
		{
			ShowSyncHudText(i, s_hHud, "%s\n \n%s", SPY_NAME, task);
		}
		else
		{
			ShowSyncHudText(i, s_hHud, "%s   %s\n \n%s", SPY_NAME, clock, task);
		}
	}
}

/** What a team does next; a spectator (`team` -1) sees both bars. */
static void Hud_Task(int team, char[] out, int maxlen)
{
	if (team < 0)
	{
		FormatEx(out, maxlen, "Bomb:   RED %d%%   BLU %d%%", Bomb_Percent(0), Bomb_Percent(1));
		return;
	}
	switch (g_Stage[team])
	{
		case SpyStage_Handler: strcopy(out, maxlen, "Find Agent Thimble and stay with him for the briefing");
		case SpyStage_Clerk: strcopy(out, maxlen, "Find Ledger, he knows where the bomb is");
		default: FormatEx(out, maxlen, "Stop the bomb!   Your crew %d%%   Other crew %d%%%s", Bomb_Percent(team), Bomb_Percent(1 - team),
			g_bWire[team] ? "" : "   (Patch makes you faster)");
	}
}
