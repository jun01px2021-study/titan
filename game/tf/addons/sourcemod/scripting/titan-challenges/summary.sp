// titan-challenges: which contracts moved this round, in one chat summary when
// it ends (titantf/titan#347). Campaign contracts come from progress.sp, daily
// contracts and the player's own contract from titan-quests and titan-contracts
// through TitanSummary_Add (include/titan/round-summary.inc). The community
// goal is not in it: everyone moves it, so it would be told every round.
//
// MvM: a wave is a round. A mission ends with its last wave, and one timer
// serves both events, so the player gets one summary.

/** Seconds after the end of a round: what the end itself counts is in by then. */
#define SUMMARY_DELAY 3.0
/** Bytes of a contract name in a line. */
#define SUMMARY_NAME 48

ArrayList g_hSummary[MAXPLAYERS + 1];
Handle g_hSummaryTimer;
bool g_bSummaryLogged;      // the proof line of this map is written
int g_iSummaryFed;          // entries other plugins fed on this map

void Summary_Init()
{
	HookEvent("teamplay_round_win", Summary_OnEnd, EventHookMode_PostNoCopy);
	HookEvent("mvm_wave_complete", Summary_OnEnd, EventHookMode_PostNoCopy);
	HookEvent("mvm_wave_failed", Summary_OnEnd, EventHookMode_PostNoCopy);
	HookEvent("mvm_mission_complete", Summary_OnEnd, EventHookMode_PostNoCopy);
	HookEvent("teamplay_round_start", Summary_OnStart, EventHookMode_PostNoCopy);
}

/** A map began or ended: a round cut short by it is not told. */
void Summary_ResetMap()
{
	g_hSummaryTimer = null; // TIMER_FLAG_NO_MAPCHANGE closed it
	g_bSummaryLogged = false;
	g_iSummaryFed = 0;
	for (int client = 1; client <= MaxClients; client++)
	{
		Summary_ResetClient(client);
	}
}

void Summary_ResetClient(int client)
{
	delete g_hSummary[client];
}

public any Native_SummaryAdd(Handle plugin, int numParams)
{
	int client = GetNativeCell(1);
	char id[80], label[32], name[192];
	GetNativeString(2, id, sizeof(id));
	GetNativeString(3, label, sizeof(label));
	GetNativeString(4, name, sizeof(name));
	g_iSummaryFed++;
	Summary_Add(client, id, label, name, GetNativeCell(5), GetNativeCell(6), GetNativeCell(7));
	return 0;
}

void Summary_Add(int client, const char[] id, const char[] label, const char[] name, int gained, int current, int goal)
{
	if (gained <= 0 || !Challenges_IsHuman(client))
	{
		return;
	}
	if (g_hSummary[client] == null)
	{
		g_hSummary[client] = new ArrayList(sizeof(SummaryEntry));
	}
	char title[192];
	strcopy(title, sizeof(title), name);
	Titan_HintCut(title, SUMMARY_NAME);
	SummaryEntry entry;
	strcopy(entry.id, sizeof(entry.id), id);
	strcopy(entry.label, sizeof(entry.label), label);
	strcopy(entry.name, sizeof(entry.name), title);
	entry.gained = gained;
	entry.current = current;
	entry.goal = goal;
	Summary_Merge(g_hSummary[client], entry);
}

public void Summary_OnEnd(Event event, const char[] name, bool dontBroadcast)
{
	if (g_hSummaryTimer == null)
	{
		g_hSummaryTimer = CreateTimer(SUMMARY_DELAY, Summary_OnTimer, _, TIMER_FLAG_NO_MAPCHANGE);
	}
}

public Action Summary_OnTimer(Handle timer)
{
	g_hSummaryTimer = null;
	Summary_Tell();
	return Plugin_Stop;
}

/** The next round began: tell the last one now if it still waits, then count from zero. */
public void Summary_OnStart(Event event, const char[] name, bool dontBroadcast)
{
	if (g_hSummaryTimer != null)
	{
		delete g_hSummaryTimer;
		Summary_Tell();
	}
	for (int client = 1; client <= MaxClients; client++)
	{
		Summary_ResetClient(client);
	}
}

/** One summary for every player with progress, and the totals start again. */
static void Summary_Tell()
{
	int players = 0;
	int goals = 0;
	for (int client = 1; client <= MaxClients; client++)
	{
		if (g_hSummary[client] == null)
		{
			continue;
		}
		if (Challenges_IsHuman(client) && Challenges_Setting(client, "contractSummary"))
		{
			players++;
			goals += g_hSummary[client].Length;
			Summary_Print(client, g_hSummary[client]);
		}
		Summary_ResetClient(client);
	}
	if (players > 0 && !g_bSummaryLogged)
	{
		g_bSummaryLogged = true;
		LogMessage("Contract summary: first of this map told %d players about %d contracts, %d updates came from other plugins (#347)", players, goals, g_iSummaryFed);
	}
}

static void Summary_Print(int client, ArrayList totals)
{
	Summary_Sort(totals);
	int shown = Summary_Shown(totals.Length);
	char line[192];
	SummaryEntry entry;
	for (int i = 0; i < shown; i++)
	{
		totals.GetArray(i, entry);
		Summary_Line(entry, line, sizeof(line));
		Titan_PrintPlain(client, "%s%s%s", i > 0 ? "" : Titan_IsMvM() ? "This wave: " : "This round: ",
			Summary_Done(entry) ? TITAN_COLOR_GOOD : "", line);
	}
	if (totals.Length > shown)
	{
		Titan_PrintPlain(client, "And %d more.", totals.Length - shown);
	}
}
