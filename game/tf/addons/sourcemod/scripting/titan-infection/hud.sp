// titan-infection: the lines near the top of the screen, once a second (heights: docs/game/HUD.md).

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
	for (int i = 1; i <= MaxClients; i++)
	{
		if (IsClientInGame(i) && !IsFakeClient(i))
		{
			ClearSyncHud(i, s_hHud);
		}
	}
	delete s_hHud;
}

void Hud_Draw()
{
	if (g_Phase != InfectionPhase_Prepare && g_Phase != InfectionPhase_Live)
	{
		return;
	}
	char score[96], human[192], scientist[128], infected[128];
	bool live = g_Phase == InfectionPhase_Live;
	if (live)
	{
		Hud_Live(score, sizeof(score), human, sizeof(human), scientist, sizeof(scientist), infected, sizeof(infected));
	}
	else if (Round_IsReady())
	{
		FormatEx(score, sizeof(score), g_Kind == InfectionKind_Escape ? "Zombie Escape\nThe robots come in %d" : "Infection\nThe infection breaks out in %d", g_iCountdown);
	}
	else
	{
		FormatEx(score, sizeof(score), "%s\n%s", g_Kind == InfectionKind_Escape ? "Zombie Escape" : "Infection",
			Inf_CountPlayers() < RULES_MIN_PLAYERS ? "Waiting for more players" : "Waiting for the round to start");
	}
	for (int i = 1; i <= MaxClients; i++)
	{
		if (!IsClientInGame(i) || IsFakeClient(i))
		{
			continue;
		}
		bool bad = g_Role[i] == InfectionRole_Infected;
		SetHudTextParams(-1.0, TITAN_HUD_TOP_Y, 1.2, bad ? 255 : 120, bad ? 110 : 230, bad ? 90 : 140, 255, 0, 0.0, 0.0, 0.0);
		if (!live)
		{
			ShowSyncHudText(i, s_hHud, "%s", score);
			continue;
		}
		switch (g_Role[i])
		{
			case InfectionRole_Infected: ShowSyncHudText(i, s_hHud, "%s\n%s", score, infected);
			case InfectionRole_Scientist: ShowSyncHudText(i, s_hHud, "%s\n%s", score, scientist);
			default: ShowSyncHudText(i, s_hHud, "%s\n%s", score, human);
		}
	}
}

static void Hud_Live(char[] score, int scoreLen, char[] human, int humanLen, char[] scientist, int scientistLen, char[] infected, int infectedLen)
{
	char clock[16];
	Rules_Clock(g_iTimeLeft, clock, sizeof(clock));
	FormatEx(score, scoreLen, "%s   Humans %d   %s %d", clock, Inf_CountHumans(),
		g_Kind == InfectionKind_Escape ? "Robots" : "Infected", Inf_CountInfected());
	if (g_Kind == InfectionKind_Escape)
	{
		strcopy(human, humanLen, Evac_IsOpen() ? "Get to the way out!" : "Stay alive until the way out opens");
		strcopy(infected, infectedLen, Evac_IsOpen() ? "Keep the humans from the way out!" : "You are a robot: get the humans");
		strcopy(scientist, scientistLen, human);
		return;
	}
	char names[128];
	Samples_Names(names, sizeof(names));
	FormatEx(human, humanLen, "Samples %d of %d\nGuard: %s", g_iSamples, g_iSamplesNeeded, names[0] == '\0' ? "a new scientist comes soon" : names);
	FormatEx(scientist, scientistLen, "Samples %d of %d\nYou are a scientist: collect them", g_iSamples, g_iSamplesNeeded);
	FormatEx(infected, infectedLen, "Samples %d of %d\nYou are infected: stop the scientists", g_iSamples, g_iSamplesNeeded);
}
