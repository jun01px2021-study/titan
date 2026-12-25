// titan-tanks: the lines near the top of the screen (heights: docs/game/HUD.md). Health and clocks are TF2's own.

static Handle s_hHud;

void Hud_Start()
{
	if (s_hHud == null)
	{
		s_hHud = CreateHudSynchronizer();
	}
}

void Hud_Clear()
{
	for (int i = 1; i <= MaxClients; i++)
	{
		if (s_hHud != null && IsClientInGame(i) && !IsFakeClient(i))
		{
			ClearSyncHud(i, s_hHud);
		}
	}
}

void Hud_Stop()
{
	Hud_Clear();
	delete s_hHud;
}

/** The wrecks for everybody, and for a tank its cannon. */
void Hud_Draw()
{
	char score[96];
	int limit = g_cvWrecks.IntValue;
	FormatEx(score, sizeof(score), "Wrecks   RED %d : %d BLU", g_iWrecks[TANKS_RED], g_iWrecks[TANKS_BLU]);
	if (limit > 0)
	{
		Format(score, sizeof(score), "%s   first to %d", score, limit);
	}
	SetHudTextParams(-1.0, TITAN_HUD_TOP_Y, 1.0, 235, 226, 202, 255, 0, 0.0, 0.0, 0.0);
	for (int i = 1; i <= MaxClients; i++)
	{
		if (!IsClientInGame(i) || IsFakeClient(i))
		{
			continue;
		}
		if (!g_bTank[i])
		{
			ShowSyncHudText(i, s_hHud, "%s", score);
			continue;
		}
		int left = Rules_SecondsLeft(GetGameTime(), g_flReadyAt[i]);
		if (left > 0)
		{
			ShowSyncHudText(i, s_hHud, "%s\nLoading %d", score, left);
		}
		else
		{
			ShowSyncHudText(i, s_hHud, "%s\nCannon ready", score);
		}
	}
}
