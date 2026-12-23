// titan-players: !help, the new-player guide (#1192) on the shared menu look
// (include/titan/menu.inc, #906). !help (and the welcome panel's Get Help)
// opens a hub of seven pages on keys 1-7: Introduction, Discord, Key
// Commands, Fun Commands, Server Commands, Plus+ Commands and Full Command
// List. 8 is always Back (the hub's Back opens !today, a later page of a
// section goes to the page before it), 9 Next and 0 Exit.
//
// The command pages list the entries of help_pure.sp in order, seven to a
// page; an entry whose command no loaded plugin registers is left out (no dead
// entries), so a page count follows what the server runs. Picking an entry
// runs its command. More help (help.sp: gems, voting, rank, maps, FAQ) is
// reached from the Full Command List page.
//
// Every `titan_help_ad_interval` seconds (180 by default, 0 = off) one chat
// line points everyone to !help. A player's first ever join (the Discord
// invite timer, discord.sp) also gets one chat line pointing to !help.

#include <titan/menu>

#define HELP_ACTION_LEN 64
#define HELP_HUB -1
#define HELP_MAX_ITEMS 64

static int s_HelpSection[MAXPLAYERS + 1];
static int s_HelpPage[MAXPLAYERS + 1];
/** What keys 1-7 of the page on screen do: "cmd:<command>", "run:<command>" (runs it, keeps the page), "site:<path>", "docs:<path>", "url:<url>", "more" or "section:<n>". */
static char s_HelpAction[MAXPLAYERS + 1][TITAN_MENU_PAGE_ITEMS][HELP_ACTION_LEN];
static int s_HelpActions[MAXPLAYERS + 1];

static ConVar g_cvHelpAdInterval;
static Handle g_hHelpAdTimer;

void HelpGuide_Init()
{
	g_cvHelpAdInterval = CreateConVar("titan_help_ad_interval", "180", "Seconds between the chat lines that point everyone to !help (0 = off)", _, true, 0.0);
	g_cvHelpAdInterval.AddChangeHook(HelpGuide_OnAdIntervalChanged);
	HelpGuide_StartAdTimer();
}

public void HelpGuide_OnAdIntervalChanged(ConVar convar, const char[] oldValue, const char[] newValue)
{
	HelpGuide_StartAdTimer();
}

static void HelpGuide_StartAdTimer()
{
	if (g_hHelpAdTimer != null)
	{
		KillTimer(g_hHelpAdTimer);
		g_hHelpAdTimer = null;
	}
	float interval = g_cvHelpAdInterval.FloatValue;
	if (interval > 0.0)
	{
		g_hHelpAdTimer = CreateTimer(interval, Timer_HelpAd, _, TIMER_REPEAT);
	}
}

public Action Timer_HelpAd(Handle timer)
{
	PrintToChatAll("%s Confused? Type %s!help%s for a list of available commands. We have a wide range of plugins for you to enjoy!", CHAT_TAG, C_BLUE, C_WHITE);
	return Plugin_Continue;
}

/** The hub: keys 1-7 open the pages, 8 Back opens !today. */
void Help_Show(int client)
{
	if (!Players_IsHuman(client))
	{
		return;
	}
	Panel panel = TitanMenu_Page("Help");
	s_HelpSection[client] = HELP_HUB;
	s_HelpPage[client] = 0;
	s_HelpActions[client] = 0;
	panel.DrawText("Welcome! Pick a page with your number keys.");
	panel.DrawText(" ");
	char name[32], action[HELP_ACTION_LEN];
	for (int i = 0; i < HELP_SECTIONS; i++)
	{
		Help_SectionName(i, name, sizeof(name));
		Format(action, sizeof(action), "section:%d", i);
		HelpGuide_Item(client, panel, name, action);
	}
	TitanMenu_PageEnd(panel, true, false);
	panel.Send(client, Panel_HelpGuide, MENU_TIME_FOREVER);
	delete panel;
}

/** Page `page` (0-based) of section `section` (HELP_SECTION_*). */
void HelpGuide_Page(int client, int section, int page = 0)
{
	if (!Players_IsHuman(client) || section < 0 || section >= HELP_SECTIONS)
	{
		return;
	}
	int items[HELP_MAX_ITEMS];
	int count = HelpGuide_SectionItems(section, items);
	int pages = count > 0 ? (count + TITAN_MENU_PAGE_ITEMS - 1) / TITAN_MENU_PAGE_ITEMS : 1;
	if (page < 0 || page >= pages)
	{
		page = 0;
	}
	char name[32];
	Help_SectionName(section, name, sizeof(name));
	Panel panel = TitanMenu_Page(name, page + 1, pages);
	s_HelpSection[client] = section;
	s_HelpPage[client] = page;
	s_HelpActions[client] = 0;
	switch (section)
	{
		case HELP_SECTION_INTRO: HelpGuide_Intro(client, panel);
		case HELP_SECTION_DISCORD: HelpGuide_Discord(client, panel);
		case HELP_SECTION_ALL: HelpGuide_All(client, panel);
		default: HelpGuide_Commands(client, panel, section, items, count, page);
	}
	TitanMenu_PageEnd(panel, true, page + 1 < pages);
	panel.Send(client, Panel_HelpGuide, MENU_TIME_FOREVER);
	delete panel;
}

/** The entries of `section` whose command a loaded plugin registers, in menu order. */
static int HelpGuide_SectionItems(int section, int items[HELP_MAX_ITEMS])
{
	int count = 0;
	char action[HELP_ACTION_LEN], label[HELP_LABEL_LEN], command[HELP_KEY_LEN];
	for (int i = 0; i < Help_ItemCount() && count < HELP_MAX_ITEMS; i++)
	{
		if (Help_ItemAt(i, action, sizeof(action), label, sizeof(label)) != section)
		{
			continue;
		}
		Help_ItemCommand(action, command, sizeof(command));
		if (CommandExists(command))
		{
			items[count++] = i;
		}
	}
	return count;
}

/** Draw item `label` (the next key, 1-7) that runs `action` when picked. */
static void HelpGuide_Item(int client, Panel panel, const char[] label, const char[] action)
{
	int n = s_HelpActions[client];
	if (n >= TITAN_MENU_PAGE_ITEMS)
	{
		return;
	}
	strcopy(s_HelpAction[client][n], HELP_ACTION_LEN, action);
	s_HelpActions[client] = n + 1;
	panel.DrawItem(label);
}

/** The website's address as players type it: "titan.tf". */
static void HelpGuide_SiteName(const char[] path, char[] out, int maxlen)
{
	Motd_SiteUrl(path, out, maxlen);
	ReplaceString(out, maxlen, "https://", "");
	ReplaceString(out, maxlen, "http://", "");
}

static void HelpGuide_Intro(int client, Panel panel)
{
	char site[96], line[128];
	HelpGuide_SiteName("/", site, sizeof(site));
	panel.DrawText("Titan is a chain of Team Fortress 2");
	panel.DrawText("servers with custom gamemodes,");
	panel.DrawText("running since 2015.");
	panel.DrawText(" ");
	panel.DrawText("Play x1000, Freak Fortress 2,");
	panel.DrawText("Achievement Idle and Trade, MvM,");
	panel.DrawText("Machine Attacks and more.");
	panel.DrawText("Type !servers to hop between them.");
	panel.DrawText(" ");
	panel.DrawText("Your items, levels and stats follow");
	panel.DrawText("you on every Titan server and on");
	Format(line, sizeof(line), "%s.", site);
	panel.DrawText(line);
	panel.DrawText(" ");
	panel.DrawText("Make yourself at home!");
	panel.DrawText(" ");
	Format(line, sizeof(line), "Open %s", site);
	HelpGuide_Item(client, panel, line, "site:/");
	if (CommandExists("sm_hop"))
	{
		HelpGuide_Item(client, panel, "Browse our servers (!servers)", "cmd:sm_hop");
	}
}

static void HelpGuide_Discord(int client, Panel panel)
{
	char url[HELP_ACTION_LEN - 4], action[HELP_ACTION_LEN];
	Discord_GetUrl(url, sizeof(url));
	panel.DrawText("Chat with the community, get news");
	panel.DrawText("and event alerts first, join");
	panel.DrawText("giveaways and talk to staff.");
	panel.DrawText(" ");
	panel.DrawText("Join the Discord now!");
	if (url[0] != '\0')
	{
		panel.DrawText(url);
		panel.DrawText(" ");
		Format(action, sizeof(action), "url:%s", url);
		HelpGuide_Item(client, panel, "Open the Discord invite", action);
	}
}

static void HelpGuide_Commands(int client, Panel panel, int section, const int[] items, int count, int page)
{
	if (section == HELP_SECTION_SERVER)
	{
		panel.DrawText("Linked to your Titan account.");
		panel.DrawText(" ");
	}
	else if (section == HELP_SECTION_PLUS)
	{
		panel.DrawText(g_Player[client].plus ? "You have Titan+. Thank you!" : "Extras for Titan+ members.");
		panel.DrawText(" ");
	}
	char action[HELP_ACTION_LEN], label[HELP_LABEL_LEN];
	for (int i = page * TITAN_MENU_PAGE_ITEMS; i < count && i < (page + 1) * TITAN_MENU_PAGE_ITEMS; i++)
	{
		Help_ItemAt(items[i], action, sizeof(action), label, sizeof(label));
		HelpGuide_Item(client, panel, label, action);
	}
	if (count == 0)
	{
		panel.DrawText("None of these run on this server.");
	}
}

static void HelpGuide_All(int client, Panel panel)
{
	char site[96];
	HelpGuide_SiteName("/docs/commands", site, sizeof(site));
	panel.DrawText("Every command, with what it does,");
	panel.DrawText("is on our website:");
	panel.DrawText(site);
	panel.DrawText(" ");
	HelpGuide_Item(client, panel, "Open the full list", "docs:/docs/commands");
	HelpGuide_Item(client, panel, "More help (gems, voting, rank, maps, FAQ)", "more");
}

public int Panel_HelpGuide(Menu menu, MenuAction action, int client, int key)
{
	if (action != MenuAction_Select || !Players_IsHuman(client))
	{
		return 0;
	}
	int section = s_HelpSection[client];
	int page = s_HelpPage[client];
	if (key == TITAN_MENU_KEY_BACK)
	{
		if (section == HELP_HUB) Today_Show(client);
		else if (page > 0) HelpGuide_Page(client, section, page - 1);
		else Help_Show(client);
		return 0;
	}
	if (key == TITAN_MENU_KEY_NEXT)
	{
		HelpGuide_Page(client, section, page + 1);
		return 0;
	}
	if (key < 1 || key > s_HelpActions[client])
	{
		return 0; // 0 Exit
	}
	HelpGuide_Run(client, s_HelpAction[client][key - 1], section, page);
	return 0;
}

/** Run a page item. Commands open their own menu; "run:" commands and links keep the page on screen. */
static void HelpGuide_Run(int client, const char[] action, int section, int page)
{
	if (strncmp(action, "section:", 8) == 0)
	{
		HelpGuide_Page(client, StringToInt(action[8]));
		return;
	}
	if (StrEqual(action, "more"))
	{
		Help_ShowMore(client);
		return;
	}
	if (strncmp(action, "cmd:", 4) == 0)
	{
		FakeClientCommand(client, action[4]);
		return;
	}
	char url[256];
	if (strncmp(action, "run:", 4) == 0)
	{
		FakeClientCommand(client, action[4]); // answers in chat; the page stays on screen
	}
	else if (strncmp(action, "site:", 5) == 0)
	{
		Motd_OpenSite(client, action[5]);
		Motd_SiteUrl(action[5], url, sizeof(url));
		PrintToChat(client, "%s %s%s", CHAT_TAG, C_BLUE, url); // for players with the HTML MOTD off
	}
	else if (strncmp(action, "docs:", 5) == 0)
	{
		Motd_SiteUrl(action[5], url, sizeof(url));
		Motd_OpenUrl(client, url);
		PrintToChat(client, "%s %s%s", CHAT_TAG, C_BLUE, url);
	}
	else if (strncmp(action, "url:", 4) == 0)
	{
		Motd_OpenUrl(client, action[4]);
		PrintToChat(client, "%s %s%s", CHAT_TAG, C_BLUE, action[4]);
	}
	HelpGuide_Page(client, section, page);
}

/** The first-join chat line (discord.sp calls it once, on a player's first ever join). */
void HelpGuide_FirstJoin(int client)
{
	PrintToChat(client, "%s New here? Type %s!help%s for a quick guide to the server.", CHAT_TAG, C_BLUE, C_WHITE);
}
