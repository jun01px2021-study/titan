// titan-contracts: ConTracker main menu and active contract view (legacy
// titan/contract/command.sp, contracker_overview.sp, contracker_active.sp).

#include <titan/menu>

void ConTracker_Init()
{
	static const char commands[][] = { "sm_j", "sm_jm", "sm_job", "sm_jobm", "sm_jobmarket", "sm_jobsmarket", "sm_cont", "sm_contract", "sm_contracts", "sm_contracker" };
	for (int i = 0; i < sizeof(commands); i++)
	{
		RegConsoleCmd(commands[i], Command_ConTracker, "Open the ConTracker: take contracts for rewards.");
	}
	// Roleplay maps use sm_jobs for their own job system (legacy g_bIsNotRP).
	char map[PLATFORM_MAX_PATH];
	GetCurrentMap(map, sizeof(map));
	if (StrContains(map, "rp_") == -1)
	{
		RegConsoleCmd("sm_jobs", Command_ConTracker, "Open the ConTracker: take contracts for rewards.");
	}
}

public Action Command_ConTracker(int client, int args)
{
	if (!Contracts_IsHuman(client))
	{
		return Plugin_Handled;
	}
	ConTracker_Open(client);
	return Plugin_Handled;
}

/**
 * The main menu. The offer count comes from the offers memory (#41), refreshed
 * in the background; only the very first open after a start waits for it.
 */
void ConTracker_Open(int client)
{
	float started = GetEngineTime();
	if (!g_bApi)
	{
		Titan_PrintToChat(client, "The ConTracker is temporarily unavailable.");
		return;
	}
	Offers_Open(client, CONTRACT_VIEW_MAIN, "Powering on ConTracker", started);
}

public Action ConTracker_Timer_Open(Handle timer, any userid)
{
	int client = GetClientOfUserId(userid);
	if (client > 0)
	{
		ConTracker_Open(client);
	}
	return Plugin_Stop;
}

/** "Name ★★★\nDescription\n— Author" header of the active contract. */
static void ConTracker_Header(int client, char[] out, int maxlen)
{
	char stars[32];
	Objective_Stars(g_Contract[client].level, stars, sizeof(stars));
	Format(out, maxlen, "%s %s\n%s\n— %s", g_Contract[client].name, stars, g_Contract[client].description, g_Contract[client].author);
}

static void ConTracker_TimeLeft(int client, bool &overdue, char[] out, int maxlen)
{
	int left = Format_SecondsLeft(client);
	overdue = left <= 0;
	Objective_TimeToString(overdue ? -left : left, out, maxlen);
}

/** quiet: a background redraw of the open menu (no sound). */
void ConTracker_Main(int client, int available, bool quiet = false)
{
	Menu menu = new Menu(ConTracker_MainHandler);
	TitanMenu_SetTitle(menu, "ConTracker"); // shared header (include/titan/menu.inc, #906)
	if (!quiet)
	{
		EmitSoundToClient(client, SND_CYOA_OPEN);
	}
	char line[768];
	if (g_Contract[client].active)
	{
		char header[384], progress[160], bar[160], left[32];
		bool overdue;
		ConTracker_Header(client, header, sizeof(header));
		Format_Progress(client, progress, sizeof(progress), bar, sizeof(bar));
		ConTracker_TimeLeft(client, overdue, left, sizeof(left));
		Format(line, sizeof(line), "Active Contract: %s\n \n%s%s\n(%s%s)\n \n", header, progress, bar, overdue ? "Overdue " : "", left);
		menu.AddItem("Current", line);
	}
	else
	{
		menu.AddItem("", "Active Contract: —\n \n", ITEMDRAW_DISABLED);
	}
	// One hub: the rotating contract pool (titan-quests, formerly !quests) sits
	// next to the ConTracker contracts, as on the website.
	if (CommandExists("sm_mycontracts"))
	{
		menu.AddItem("Mine", "Your Contracts (pool)");
	}
	if (available > 0)
	{
		Format(line, sizeof(line), "Limited Timed Contracts (x%d Available)", available);
		menu.AddItem("Limited", line);
	}
	else
	{
		menu.AddItem("Limited", "Limited Timed Contracts (out of stock)", ITEMDRAW_DISABLED);
	}
	menu.AddItem("Off", "Power Off");
	menu.ExitBackButton = CommandExists("sm_today"); // Back: the !today hub, like !help
	if (menu.Display(client, MENU_TIME_FOREVER))
	{
		Offers_Shown(client, menu, CONTRACT_VIEW_MAIN);
	}
}

public int ConTracker_MainHandler(Menu menu, MenuAction action, int client, int param)
{
	if (action == MenuAction_Select)
	{
		char item[16];
		menu.GetItem(param, item, sizeof(item));
		if (StrEqual(item, "Current"))
		{
			ConTracker_Active(client);
		}
		else if (StrEqual(item, "Mine"))
		{
			FakeClientCommand(client, "sm_mycontracts");
		}
		else if (StrEqual(item, "Limited"))
		{
			Offers_Authors(client);
		}
		else if (StrEqual(item, "Off"))
		{
			EmitSoundToClient(client, SND_CYOA_CLOSE);
		}
	}
	else if (action == MenuAction_Cancel && param == MenuCancel_ExitBack)
	{
		FakeClientCommand(client, "sm_today");
	}
	else if (action == MenuAction_End)
	{
		Offers_Closed(menu);
		delete menu;
	}
	return 0;
}

/** Legacy ConTracker_ViewActiveContract: details, objectives, rewards, turn in / cancel. */
void ConTracker_Active(int client)
{
	Menu menu = new Menu(ConTracker_ActiveHandler);
	Titan_MenuTitle(menu, "ConTracker -> Active Contract\n \n");
	EmitSoundToClient(client, SND_CYOA_OPEN);
	if (!g_Contract[client].active)
	{
		menu.AddItem("", "Active Contract: —", ITEMDRAW_DISABLED);
		menu.ExitBackButton = true;
		menu.Display(client, MENU_TIME_FOREVER);
		return;
	}
	char header[384], details[1536], expected[96], left[32], number[16], goal[16];
	bool overdue;
	ConTracker_Header(client, header, sizeof(header));
	Format(header, sizeof(header), "%s\n \n", header);
	menu.AddItem("Current", header);

	ConTracker_TimeLeft(client, overdue, left, sizeof(left));
	Format_Expected(client, overdue, true, expected, sizeof(expected));
	Format(details, sizeof(details), "Contract Details\n    %s\n    (%s%s)\n \n    Objectives", expected, overdue ? "Overdue " : "", left);
	for (int i = 0; i < g_Contract[client].taskCount; i++)
	{
		if (g_Contract[client].scoreMode)
		{
			Objective_Number(g_Tasks[client][i].goal, goal, sizeof(goal));
			Format(details, sizeof(details), "%s\n      ∟ %s +%s CP", details, g_Tasks[client][i].name, goal);
		}
		else
		{
			Objective_Number(Contracts_TaskCurrent(client, i), number, sizeof(number));
			Objective_Number(g_Tasks[client][i].goal, goal, sizeof(goal));
			Format(details, sizeof(details), "%s\n      ∟ %s %s/%s", details, g_Tasks[client][i].name, number, goal);
		}
	}
	StrCat(details, sizeof(details), "\n \n    Rewards");
	int rewards = TitanAPI_GetArrayLength(client, "contracts.active.rewards");
	char path[64], label[128];
	for (int i = 0; i < rewards; i++)
	{
		Format(path, sizeof(path), "contracts.active.rewards.%d.label", i);
		if (TitanAPI_GetString(client, path, label, sizeof(label)))
		{
			TitanAPI_SanitizeRemoteText(label, sizeof(label));
			Format(details, sizeof(details), "%s\n      ∟ %s", details, label);
		}
	}
	if (rewards <= 0)
	{
		StrCat(details, sizeof(details), "\n    There are no rewards.");
	}
	StrCat(details, sizeof(details), "\n \n");
	menu.AddItem("Current", details);

	if (g_Contract[client].status == CONTRACT_STATUS_COMPLETE)
	{
		menu.AddItem("TurnIn", ">>> Turn In Contract");
	}
	else if (g_Contract[client].status == CONTRACT_STATUS_ACTIVE)
	{
		menu.AddItem("Cancel", "Cancel Contract");
	}
	// Track / Untrack: an untracked contract still counts, it is only hidden
	// from the side panel (#748).
	menu.AddItem("Track", TitanTracking_Is(client, "contract", g_Contract[client].runId)
		? "Untrack (hide from the side panel)" : "Track (show on the side panel)");
	menu.ExitBackButton = true;
	menu.Display(client, MENU_TIME_FOREVER);
}

public int ConTracker_ActiveHandler(Menu menu, MenuAction action, int client, int param)
{
	if (action == MenuAction_Select)
	{
		char item[16];
		menu.GetItem(param, item, sizeof(item));
		if (StrEqual(item, "TurnIn"))
		{
			Actions_TurnIn(client);
		}
		else if (StrEqual(item, "Cancel"))
		{
			Actions_CancelMenu(client);
		}
		else if (StrEqual(item, "Track"))
		{
			ConTracker_ToggleTrack(client);
		}
		else
		{
			ConTracker_Active(client);
		}
	}
	else if (action == MenuAction_Cancel && param == MenuCancel_ExitBack)
	{
		ConTracker_Open(client);
	}
	else if (action == MenuAction_End)
	{
		delete menu;
	}
	return 0;
}

/** Track or untrack the open contract (`tracking.set`), shown at once, then the view again. */
static void ConTracker_ToggleTrack(int client)
{
	if (!g_Contract[client].active || !g_bApi)
	{
		return;
	}
	bool tracked = !TitanTracking_Is(client, "contract", g_Contract[client].runId);
	if (!TitanTracking_Set(client, "contract", g_Contract[client].runId, tracked))
	{
		Titan_PrintToChat(client, "Service temporarily unavailable. Please try again later.");
	}
	else
	{
		TitanTracking_PatchLocal(client, "contract", g_Contract[client].runId, tracked);
		PrintHintText(client, tracked ? "Contract tracked.\nIt shows on the side panel." : "Contract untracked.\nIt still counts, hidden from the side panel.");
		Panel_Refresh(client);
	}
	ConTracker_Active(client);
}

/** A refused Track / Untrack: the server's list comes back, with the reason. */
void ConTracker_OnTrackResult(const char[] steamId64, TitanEventStatus status, const char[] code)
{
	if (status != TitanEvent_Rejected && status != TitanEvent_Expired)
	{
		return;
	}
	int client = TitanAPI_FindClientBySteamId64(steamId64);
	if (client > 0)
	{
		TitanAPI_RefreshPlayer(client, "tracking");
		TitanTracking_Refused(client, code);
	}
}
