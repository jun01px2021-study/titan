// titan-players: profile viewer (legacy titan/profile.sp). !profile [name]
// lists the players (or opens one), shows user id, country, session time,
// level/XP, ranks and balances, plus a statistics page. Everything comes from
// the cached snapshot; nothing is queried. Fixes the legacy KDR, which used
// the viewer's kills instead of the target's. Opened from a leaderboard row
// (board_profile.sp), Back returns to that board page; from !today or !help it
// returns there (#1915).

/** What opened a profile: Back goes there. */
enum ProfileFrom
{
	ProfileFrom_List = 0, // !profile
	ProfileFrom_Board,
	ProfileFrom_Today,
	ProfileFrom_Help
}

static ProfileFrom g_eProfileFrom[MAXPLAYERS + 1];
static int g_iProfileFirst[MAXPLAYERS + 1];                    // first row of the page of the list
static char g_sProfileTyped[MAXPLAYERS + 1][TITAN_SEARCH_LEN]; // the name the list shows the hits of

void Profile_Init()
{
	RegConsoleCmd("sm_p", Command_Profiles, "View player profiles: sm_profile [name]");
	RegConsoleCmd("sm_pro", Command_Profiles, "View player profiles: sm_profile [name]");
	RegConsoleCmd("sm_prof", Command_Profiles, "View player profiles: sm_profile [name]");
	RegConsoleCmd("sm_profile", Command_Profiles, "View player profiles: sm_profile [name]");
	RegConsoleCmd("sm_profiles", Command_Profiles, "View player profiles: sm_profile [name]");
}

void Profile_OnDisconnect(int client)
{
	g_eProfileFrom[client] = ProfileFrom_List;
	g_iProfileFirst[client] = 0;
	g_sProfileTyped[client][0] = '\0';
}

public Action Command_Profiles(int client, int args)
{
	if (!Players_IsHuman(client))
	{
		return Plugin_Handled;
	}
	g_iProfileFirst[client] = 0;
	if (Lists_Typed(args, g_sProfileTyped[client], sizeof(g_sProfileTyped[])))
	{
		ArrayList hits = new ArrayList();
		int found = Lists_Players(g_sProfileTyped[client], hits);
		int target = found == 1 ? GetClientOfUserId(hits.Get(0)) : 0;
		delete hits;
		if (target > 0)
		{
			g_sProfileTyped[client][0] = '\0';
			Profile_Show(client, target);
			return Plugin_Handled;
		}
		if (found == 0)
		{
			Players_Reply(client, "Nobody here is called %s%s%s. Pick a player from the list.", C_BLUE, g_sProfileTyped[client], C_WHITE);
		}
	}
	Profile_ShowList(client);
	return Plugin_Handled;
}

static void Profile_AddPlayer(Menu menu, int target)
{
	char id[16], name[MAX_NAME_LENGTH];
	IntToString(GetClientUserId(target), id, sizeof(id));
	GetClientName(target, name, sizeof(name));
	menu.AddItem(id, name);
}

/** The players that fit the typed name when there are several, else everyone. */
static void Profile_ShowList(int client)
{
	Menu menu = new Menu(Menu_Profiles, MENU_ACTIONS_DEFAULT | MenuAction_Cancel);
	if (g_sProfileTyped[client][0] != '\0')
	{
		ArrayList hits = new ArrayList();
		int found = Lists_Players(g_sProfileTyped[client], hits);
		if (found > 1)
		{
			char title[TITAN_MENU_WIDTH * 4 + 4];
			Lists_Row(title, sizeof(title), "Profiles -> ", g_sProfileTyped[client], "");
			Titan_MenuTitle(menu, "%s", title);
			for (int i = 0; i < found; i++)
			{
				Profile_AddPlayer(menu, GetClientOfUserId(hits.Get(i)));
			}
		}
		else
		{
			g_sProfileTyped[client][0] = '\0';
		}
		delete hits;
	}
	if (g_sProfileTyped[client][0] == '\0')
	{
		Titan_MenuTitle(menu, "Profiles\n \n");
		menu.AddItem("web", "[Web UI: My Profile]");
		char id[16];
		IntToString(GetClientUserId(client), id, sizeof(id));
		menu.AddItem(id, "Mine");
		for (int i = 1; i <= MaxClients; i++)
		{
			if (i != client && Players_IsHuman(i))
			{
				Profile_AddPlayer(menu, i);
			}
		}
	}
	menu.ExitBackButton = true;
	menu.DisplayAt(client, Lists_First(g_iProfileFirst[client], menu.ItemCount), MENU_TIME_FOREVER);
}

/** The picked player left meanwhile. */
static void Profile_Gone(int client)
{
	Players_Reply(client, "That player has left the server.");
	Profile_Back(client);
}

/** Back from a profile: to what opened it. */
static void Profile_Back(int client)
{
	switch (g_eProfileFrom[client])
	{
		case ProfileFrom_Board: Board_Back(client);
		case ProfileFrom_Today: Today_Show(client);
		case ProfileFrom_Help: HelpGuide_Reopen(client);
		default: Profile_ShowList(client);
	}
}

public int Menu_Profiles(Menu menu, MenuAction action, int client, int item)
{
	switch (action)
	{
		case MenuAction_Select:
		{
			char info[16];
			menu.GetItem(item, info, sizeof(info));
			g_iProfileFirst[client] = menu.Selection;
			if (StrEqual(info, "web"))
			{
				char steamId[24], path[64];
				GetClientAuthId(client, AuthId_SteamID64, steamId, sizeof(steamId));
				Format(path, sizeof(path), "/u/%s", steamId);
				Motd_OpenSite(client, path);
			}
			else
			{
				int target = GetClientOfUserId(StringToInt(info));
				if (target > 0)
				{
					Profile_Show(client, target);
				}
				else
				{
					g_eProfileFrom[client] = ProfileFrom_List;
					Profile_Gone(client);
				}
			}
		}
		case MenuAction_Cancel:
		{
			if (item == MenuCancel_ExitBack && g_sProfileTyped[client][0] != '\0')
			{
				// From the hits to everyone.
				g_sProfileTyped[client][0] = '\0';
				g_iProfileFirst[client] = 0;
				Profile_ShowList(client);
			}
			else if (item == MenuCancel_ExitBack)
			{
				Today_Show(client);
			}
		}
		case MenuAction_End:
		{
			delete menu;
		}
	}
	return 0;
}

static bool Profile_IsPlus(int target)
{
	return g_Player[target].plus || CheckCommandAccess(target, "custom6_admin", ADMFLAG_CUSTOM6, false);
}

/** XP inside the current (shown) level and the level's span (display). */
void Profile_LevelXp(int target, int &current, int &span)
{
	Profile_LevelSpan(g_Player[target].level, g_Player[target].score, g_Player[target].spentXp,
		g_Player[target].levelProgress, current, span);
}

/** Profile_LevelXp from plain values (also for a player who is not here). */
void Profile_LevelSpan(int level, int score, int spentXp, float progress, int &current, int &span)
{
	int inLevel;
	TitanLevel_Progress(TitanLevel_ShownXp(score, spentXp), inLevel, span);
	if (level <= 1)
	{
		span = 2000;
	}
	current = RoundToFloor(progress * float(span));
}

/** The profile of a player on this server. `from`: where Back goes. */
void Profile_Show(int client, int target, ProfileFrom from = ProfileFrom_List)
{
	if (!Players_IsHuman(target))
	{
		return;
	}
	g_eProfileFrom[client] = from;
	char userId[32], level[TITAN_LEVEL_TEXT], xp[16], span[16], total[16], rank[16], national[16], gems[16], credits[40], lucky[16];
	int current, levelSpan;
	Profile_LevelXp(target, current, levelSpan);
	strcopy(userId, sizeof(userId), g_Player[target].userId);
	TitanLevel_Format(g_Player[target].level, level, sizeof(level), _, g_Player[target].season);
	Titan_FormatNumber(current, xp, sizeof(xp));
	Titan_FormatNumber(levelSpan, span, sizeof(span));
	Titan_FormatNumber(g_Player[target].score, total, sizeof(total));
	Titan_FormatNumber(g_Player[target].rankGlobal, rank, sizeof(rank));
	Titan_FormatNumber(g_Player[target].rankNational, national, sizeof(national));
	Titan_FormatNumber(g_Player[target].gems, gems, sizeof(gems));
	Titan_FormatBalance(g_Player[target].credits, credits, sizeof(credits));
	Titan_FormatNumber(g_Player[target].lucky, lucky, sizeof(lucky));

	Menu menu = new Menu(Menu_Profile, MENU_ACTIONS_DEFAULT | MenuAction_Cancel);
	// One line per fact group (#1704): the page stays short enough for Statistics to show.
	Titan_MenuTitle(menu, "%N (%s)\nLevel %s, %s / %s XP\nTotal XP: %s\nRank: #%s, #%s in %s\nGems: %s, Lucky Coins: %s\nCredits: %s\nSession: %.0f min\nUser Id: %s\n \n",
		target, Profile_IsPlus(target) ? "Titan Plus" : "Player", level, xp, span, total, rank, national,
		g_Player[target].country[0] != '\0' ? g_Player[target].country : "Unknown", gems, lucky, credits,
		GetClientTime(target) / 60.0, userId[0] != '\0' ? userId : "-");
	char info[24];
	Format(info, sizeof(info), "%d,Statistics", GetClientUserId(target));
	menu.AddItem(info, "Statistics");
	menu.ExitBackButton = true;
	menu.Display(client, MENU_TIME_FOREVER);
}

public int Menu_Profile(Menu menu, MenuAction action, int client, int item)
{
	switch (action)
	{
		case MenuAction_Select:
		{
			char info[24], parts[2][16];
			menu.GetItem(item, info, sizeof(info));
			ExplodeString(info, ",", parts, sizeof(parts), sizeof(parts[]));
			int target = GetClientOfUserId(StringToInt(parts[0]));
			if (target > 0 && StrEqual(parts[1], "Statistics"))
			{
				Profile_ShowStatistics(client, target);
			}
			else
			{
				Profile_Gone(client);
			}
		}
		case MenuAction_Cancel:
		{
			if (item == MenuCancel_ExitBack)
			{
				Profile_Back(client);
			}
		}
		case MenuAction_End:
		{
			delete menu;
		}
	}
	return 0;
}

void Profile_ShowStatistics(int client, int target)
{
	Menu menu = new Menu(Menu_ProfileStatistics, MENU_ACTIONS_DEFAULT | MenuAction_Cancel);
	Titan_MenuTitle(menu, "%N's Statistics\n%s\n \n", target, Profile_IsPlus(target) ? "Titan Plus" : "Player");
	char id[16];
	IntToString(GetClientUserId(target), id, sizeof(id));
	Profile_AddStatistics(menu, id, g_Player[target].kills, g_Player[target].assists, g_Player[target].deaths,
		g_Player[target].roundsWon, g_Player[target].robotKills, g_Player[target].robotAssists, g_Player[target].robotDeaths);
	menu.ExitBackButton = true;
	menu.Display(client, MENU_TIME_FOREVER);
}

/** The rows of a statistics page, text only (each item carries `info`). */
void Profile_AddStatistics(Menu menu, const char[] info, int kills, int assists, int deaths, int roundsWon,
	int robotKills, int robotAssists, int robotDeaths)
{
	char text[128], k[16], a[16], d[16], rounds[16];
	Titan_FormatNumber(kills, k, sizeof(k));
	Titan_FormatNumber(assists, a, sizeof(a));
	Titan_FormatNumber(deaths, d, sizeof(d));
	Titan_FormatNumber(roundsWon, rounds, sizeof(rounds));
	Format(text, sizeof(text), "Players: %s K, %s A, %s D, %.2f KDR", k, a, d, Players_Kdr(kills, deaths));
	menu.AddItem(info, text, ITEMDRAW_DISABLED);
	Format(text, sizeof(text), "Rounds won: %s", rounds);
	menu.AddItem(info, text, ITEMDRAW_DISABLED);
	Titan_FormatNumber(robotKills, k, sizeof(k));
	Titan_FormatNumber(robotAssists, a, sizeof(a));
	Titan_FormatNumber(robotDeaths, d, sizeof(d));
	Format(text, sizeof(text), "Robots: %s K, %s A, %s D, %.2f KDR", k, a, d, Players_Kdr(robotKills, robotDeaths));
	menu.AddItem(info, text, ITEMDRAW_DISABLED);
}

public int Menu_ProfileStatistics(Menu menu, MenuAction action, int client, int item)
{
	if (action == MenuAction_Cancel && item == MenuCancel_ExitBack)
	{
		char id[16];
		menu.GetItem(0, id, sizeof(id));
		int target = GetClientOfUserId(StringToInt(id));
		if (target > 0)
		{
			Profile_Show(client, target, g_eProfileFrom[client]);
		}
		else
		{
			Profile_Gone(client);
		}
	}
	else if (action == MenuAction_End)
	{
		delete menu;
	}
	return 0;
}
