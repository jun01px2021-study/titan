// titan-players: website pages with a chat command and a row in the "Website
// pages" menu (titantf/titan#1852): !pages, !today and !settings lead there.
// A new page is one row of g_SitePages. A row without commands is a page whose
// command another plugin still registers (titan-server/links.sp,
// titan-store/web.sp): it is in the menu only.
//
// Pages open signed in, as !inbox does (motd.sp). A player who turned web
// pages off in TF2 gets the address in chat instead.
//
// scripts/game/docs-gen.ts reads the table for the command lists, and
// scripts/game/site-pages.test.ts checks that every address is a real page.

#include <titan/menu>
#include <titan/common/utc>

enum
{
	PageGroup_Season = 0, // no group of its own: these rows stand first in the menu
	PageGroup_Shop,
	PageGroup_Play,
	PageGroup_People,
	PageGroup_Help,
	PAGE_GROUPS
}

static const char g_sPageGroups[][] = { "Season", "Shop and items", "Play", "People", "Help" };

enum struct SitePage
{
	char commands[64]; // space separated, "" when another plugin has them
	char path[40];
	char title[32];
	char help[80];
	int group;
	int from;          // in the menu from this day (month * 100 + day, UTC) ...
	int to;            // ... to this one; 0 and 0: all year. The command always works.
}

static SitePage g_SitePages[] =
{
	{ "sm_advent", "/advent", "Advent calendar", "Open today's door of the advent calendar.", PageGroup_Season, 1201, 1225 },
	{ "sm_santa sm_secretsanta", "/secret-santa", "Secret Santa", "Give a gift and get one: Secret Santa.", PageGroup_Season, 1201, 123 },
	{ "sm_calendar sm_cal", "/calendar", "Calendar", "Open the calendar of events and announcements.", PageGroup_Season, 0, 0 },

	{ "sm_supply sm_supplies", "/supply", "Supply Store", "Open the Supply Store.", PageGroup_Shop, 0, 0 },
	{ "sm_bank", "/bank", "Bank", "Open the bank: gems, credits and withdrawals.", PageGroup_Shop, 0, 0 },
	{ "", "/cart", "Shopping cart", "", PageGroup_Shop, 0, 0 },
	{ "", "/market", "Market", "", PageGroup_Shop, 0, 0 },
	{ "", "/gifts", "Gifts", "", PageGroup_Shop, 0, 0 },
	{ "", "/promotions", "Promo codes", "", PageGroup_Shop, 0, 0 },
	{ "", "/collection", "Collection", "", PageGroup_Shop, 0, 0 },
	{ "sm_drops", "/drops", "Recent drops", "See what players found on our servers.", PageGroup_Shop, 0, 0 },
	{ "", "/plus", "Titan+", "", PageGroup_Shop, 0, 0 },

	{ "sm_dailies sm_daily", "/dailies", "Daily tasks", "Open your daily tasks and collect their gems.", PageGroup_Play, 0, 0 },
	{ "", "/arcade/lottery", "Lottery", "", PageGroup_Play, 0, 0 },
	{ "", "/arcade/giveaways", "Giveaways", "", PageGroup_Play, 0, 0 },
	{ "", "/servers", "Servers", "", PageGroup_Play, 0, 0 },
	{ "", "/maps", "Maps", "", PageGroup_Play, 0, 0 },
	{ "sm_worldmap", "/worldmap", "World map", "See where our players come from.", PageGroup_Play, 0, 0 },

	{ "sm_guild sm_guilds", "/guilds", "Guilds", "Open the guilds: find one or see yours.", PageGroup_People, 0, 0 },
	{ "", "/forum", "Forum", "", PageGroup_People, 0, 0 },
	{ "sm_workshop", "/workshop", "Workshop", "Open the workshop: items made by players.", PageGroup_People, 0, 0 },
	{ "sm_referral sm_referrals", "/referrals", "Invite friends", "Invite friends to Titan with your own link.", PageGroup_People, 0, 0 },
	{ "", "/notifications", "Your inbox", "", PageGroup_People, 0, 0 },

	{ "", "/rules", "Rules", "", PageGroup_Help, 0, 0 },
	{ "", "/commands", "All commands", "", PageGroup_Help, 0, 0 },
	{ "", "/support", "Contact staff", "", PageGroup_Help, 0, 0 },
	{ "", "/downloads", "Downloads", "", PageGroup_Help, 0, 0 }
};

static StringMap g_PageByCommand;
static int g_iPageWanted[MAXPLAYERS + 1]; // the page TF2's answer about web pages is for

void Pages_Init()
{
	g_PageByCommand = new StringMap();
	char names[4][32];
	for (int i = 0; i < sizeof(g_SitePages); i++)
	{
		if (g_SitePages[i].commands[0] == '\0')
		{
			continue;
		}
		int count = ExplodeString(g_SitePages[i].commands, " ", names, sizeof(names), sizeof(names[]));
		for (int j = 0; j < count; j++)
		{
			g_PageByCommand.SetValue(names[j], i);
			RegConsoleCmd(names[j], Command_SitePage, g_SitePages[i].help);
		}
	}
	RegConsoleCmd("sm_pages", Command_Pages, "Open the list of website pages.");
}

public Action Command_SitePage(int client, int args)
{
	char command[32];
	GetCmdArg(0, command, sizeof(command));
	Titan_StringToLower(command);
	int page;
	if (Players_IsHuman(client) && g_PageByCommand.GetValue(command, page))
	{
		Pages_Open(client, page);
	}
	return Plugin_Handled;
}

public Action Command_Pages(int client, int args)
{
	Pages_Show(client);
	return Plugin_Handled;
}

/* ---------------------------------- open ----------------------------------- */

static void Pages_Open(int client, int page)
{
	g_iPageWanted[client] = page;
	if (QueryClientConVar(client, "cl_disablehtmlmotd", Pages_OnQueried, GetClientUserId(client)) == QUERYCOOKIE_FAILED)
	{
		Motd_OpenSite(client, g_SitePages[page].path);
	}
}

public void Pages_OnQueried(QueryCookie cookie, int client, ConVarQueryResult result, const char[] cvarName, const char[] cvarValue, any userId)
{
	if (GetClientOfUserId(userId) != client || !Players_IsHuman(client))
	{
		return;
	}
	int page = g_iPageWanted[client];
	if (result == ConVarQuery_Okay && StringToInt(cvarValue) != 0)
	{
		char url[256];
		Motd_SiteUrl(g_SitePages[page].path, url, sizeof(url));
		PrintToChat(client, "%s %s: open %s%s%s in your browser. Your game has web pages turned off.", CHAT_TAG, g_SitePages[page].title, C_BLUE, url, C_WHITE);
		return;
	}
	Motd_OpenSite(client, g_SitePages[page].path);
}

/* ---------------------------------- menu ----------------------------------- */

static bool Pages_Offered(int page)
{
	int year, month, day, hour, minute, weekday;
	Titan_UtcParts(GetTime(), year, month, day, hour, minute, weekday);
	return Pages_InSeason(g_SitePages[page].from, g_SitePages[page].to, month * 100 + day);
}

/** The seasonal pages that run now, then the groups. Back opens !today. */
void Pages_Show(int client)
{
	if (!Players_IsHuman(client))
	{
		return;
	}
	Menu menu = new Menu(Menu_Pages, MENU_ACTIONS_DEFAULT | MenuAction_Cancel);
	TitanMenu_SetTitle(menu, "Website pages");
	Pages_AddRows(menu, PageGroup_Season);
	char info[8];
	for (int group = PageGroup_Season + 1; group < PAGE_GROUPS; group++)
	{
		Format(info, sizeof(info), "g%d", group);
		menu.AddItem(info, g_sPageGroups[group]);
	}
	menu.ExitBackButton = true;
	menu.Display(client, MENU_TIME_FOREVER);
}

static void Pages_ShowGroup(int client, int group, int position)
{
	Menu menu = new Menu(Menu_Pages, MENU_ACTIONS_DEFAULT | MenuAction_Cancel);
	char title[64];
	Format(title, sizeof(title), "Website pages -> %s", g_sPageGroups[group]);
	TitanMenu_SetTitle(menu, title);
	Pages_AddRows(menu, group);
	menu.ExitBackButton = true;
	menu.DisplayAt(client, position, MENU_TIME_FOREVER);
}

static void Pages_AddRows(Menu menu, int group)
{
	char info[8];
	for (int i = 0; i < sizeof(g_SitePages); i++)
	{
		if (g_SitePages[i].group == group && Pages_Offered(i))
		{
			IntToString(i, info, sizeof(info));
			menu.AddItem(info, g_SitePages[i].title);
		}
	}
}

/** Both menus: a row is "g<group>" or the number of a page. */
public int Menu_Pages(Menu menu, MenuAction action, int client, int item)
{
	switch (action)
	{
		case MenuAction_Select:
		{
			char info[8];
			menu.GetItem(item, info, sizeof(info));
			if (info[0] == 'g')
			{
				Pages_ShowGroup(client, StringToInt(info[1]), 0);
				return 0;
			}
			int page = StringToInt(info);
			int group = g_SitePages[page].group;
			if (StrContains(g_SitePages[page].path, "/arcade/") == 0)
			{
				// "/arcade/lottery" is !lottery of titan-store: it asks for 18+ first,
				// perhaps with a menu of its own, so this one does not come back.
				FakeClientCommand(client, "sm_%s", g_SitePages[page].path[8]);
				return 0;
			}
			Pages_Open(client, page);
			if (group == PageGroup_Season)
			{
				Pages_Show(client);
			}
			else
			{
				Pages_ShowGroup(client, group, menu.Selection);
			}
		}
		case MenuAction_Cancel:
		{
			if (item == MenuCancel_ExitBack)
			{
				char info[8];
				menu.GetItem(0, info, sizeof(info));
				if (info[0] != 'g' && g_SitePages[StringToInt(info)].group != PageGroup_Season)
				{
					Pages_Show(client);
				}
				else
				{
					Today_Show(client);
				}
			}
		}
		case MenuAction_End:
		{
			delete menu;
		}
	}
	return 0;
}
