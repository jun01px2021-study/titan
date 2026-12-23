// titan-hire: the small line on the side panel of titan-hud (optional): time
// left and gems earned while a job runs, or why its clock stands still.

#define HIRE_PANEL_OWNER "hire"
#define HIRE_PANEL_ORDER 5   // above everything else: the player is at work

public void TitanHud_OnPanelRefresh(int client)
{
	if (!g_bHud || !Hire_IsHuman(client))
	{
		return;
	}
	int job = g_JobCount > 0 ? Hire_JobOf(client) : -1;
	if (job == -1 || !Hire_IsOpen(job))
	{
		TitanHud_ClearPanel(client, HIRE_PANEL_OWNER);
		return;
	}
	char text[192];
	Panel_Text(client, job, text, sizeof(text));
	StrCat(text, sizeof(text), "\n \n");
	TitanHud_SetPanelLine(client, HIRE_PANEL_OWNER, HIRE_PANEL_ORDER, text);
}

/** Two short lines about a running or stopped job, for the panel and the menu. */
void Panel_Text(int client, int job, char[] out, int maxlen)
{
	char left[32], steamId[HIRE_STEAM_LEN];
	Hire_SteamOf(client, steamId, sizeof(steamId));
	bool isTarget = StrEqual(g_Jobs[job].target, steamId);
	int minutes = Hire_Minutes(job);
	int gems = isTarget ? Hire_Payout(minutes, g_Jobs[job].price, g_Jobs[job].feePercent) : minutes * g_Jobs[job].price;
	Titan_DurationToString(Hire_SecondsLeft(job), left, sizeof(left));
	if (StrEqual(g_Jobs[job].state, "run"))
	{
		FormatEx(out, maxlen, "%s: %s left\n%d gems %s", isTarget ? "At work" : "Target hired", left, gems,
			isTarget ? "earned" : "spent");
		return;
	}
	char why[48];
	Panel_Why(g_Jobs[job].state, isTarget, why, sizeof(why));
	FormatEx(out, maxlen, "Clock stopped: %s left\n%s\n%d gems %s", left, why, gems, isTarget ? "earned" : "spent");
}

static void Panel_Why(const char[] state, bool isTarget, char[] out, int maxlen)
{
	if (StrEqual(state, "left"))
	{
		strcopy(out, maxlen, "The other player left");
	}
	else if (StrEqual(state, "team"))
	{
		strcopy(out, maxlen, "Join opposite teams");
	}
	else if (StrEqual(state, "away"))
	{
		strcopy(out, maxlen, isTarget ? "Go back to your spot" : "Your target is not in place");
	}
	else if (StrEqual(state, "map"))
	{
		strcopy(out, maxlen, "Waiting after the map change");
	}
	else
	{
		strcopy(out, maxlen, "Starting");
	}
}

void Panel_Clear(int client)
{
	if (g_bHud && Hire_IsHuman(client))
	{
		TitanHud_ClearPanel(client, HIRE_PANEL_OWNER);
	}
}
