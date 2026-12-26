// !rebirth (#777): what a rebirth resets, what stays and what it gives, then
// a confirm step that sends `economy.rebirth {from}`, the same as the
// website's rebirth page. The API checks the level and applies every rebirth
// the XP since the last one pays for; the `economy.rebirth` notice that comes
// with the answer does the announcement (LevelUp_OnRebirth).
// The panel also lists the rebirth perks (#756): the credit bonus and chest
// luck come from the API (`profile.rebirth.creditPct` / `chestLuckPct`), the
// next milestone from the display mirror below.

#include <titan/site>

#define REBIRTH_PAGE "/rebirth"
#define REBIRTH_PERK_FROM 5

// Display mirror of REBIRTH_MILESTONES in packages/contracts/src/rebirth-perks.ts
// (the API applies them; keep both in step).
static const int g_iRebirthMilestoneAt[7] = { 10, 15, 20, 25, 30, 40, 50 };
static const char g_sRebirthMilestoneText[7][] =
{
	"Level-up chests are at least Uncommon",
	"Level-up credits start at $5.00 instead of $1.00",
	"Level-up chests are at least Rare",
	"Level-up credits start at $10.00 instead of $1.00",
	"Level-up credits start at $15.00 instead of $1.00",
	"Level-up chests are at least Epic",
	"Level-up credits start at $20.00 instead of $1.00"
};

static bool g_bRebirthPending[MAXPLAYERS + 1];

void Rebirth_Init()
{
	RegConsoleCmd("sm_rebirth", Command_Rebirth, "Rebirth: start your level over for a permanent career XP boost");
	LogMessage("titan-economy: menu sweep, rebirth opens its web page");
}

void Rebirth_Reset(int client)
{
	g_bRebirthPending[client] = false;
}

public Action Command_Rebirth(int client, int args)
{
	if (client == 0)
	{
		ReplyToCommand(client, "%sIn-game only.", TITAN_TAG_PLAIN);
		return Plugin_Handled;
	}
	Titan_LoadingUntil(client, Rebirth_Loaded, Rebirth_ShowInfo, 0, "Loading your profile");
	return Plugin_Handled;
}

static bool Rebirth_Loaded(int client)
{
	return g_bApi && g_bLoaded[client];
}

static bool Rebirth_Ready(int client)
{
	return g_iLevel[client] >= g_iRebirthNext[client];
}

/** Website address of the rebirth page (titan-players' `titan_site_url`, else titan.tf). */
static void Rebirth_SiteUrl(char[] out, int maxlen)
{
	char site[128];
	ConVar cv = FindConVar("titan_site_url");
	if (cv != null)
	{
		cv.GetString(site, sizeof(site));
	}
	if (site[0] == '\0')
	{
		strcopy(site, sizeof(site), "https://titan.tf");
	}
	int len = strlen(site);
	if (len > 0 && site[len - 1] == '/')
	{
		site[len - 1] = '\0';
	}
	Format(out, maxlen, "%s%s", site, REBIRTH_PAGE);
}

static void Rebirth_ShowInfo(int client, any data)
{
	int next = g_iRebirths[client] + 1;
	char now[TITAN_LEVEL_TEXT], lifetime[16], name[TITAN_REBIRTH_NAME], needed[16], multiplier[16], line[256];
	TitanLevel_Format(g_iLevel[client], now, sizeof(now));
	Titan_FormatNumber(Economy_LifetimeLevel(client), lifetime, sizeof(lifetime));
	TitanLevel_RebirthName(next, name, sizeof(name));
	Titan_FormatNumber(g_iRebirthNext[client], needed, sizeof(needed));
	Boosts_Label(TITAN_REBIRTH_BOOST_PCT[TitanLevel_RuleIndex(next)], multiplier, sizeof(multiplier));

	Panel panel = new Panel();
	Titan_PanelTitle(panel, "Rebirth\n \n");
	Format(line, sizeof(line), "Your level: %s (lifetime level %s)", now, lifetime);
	panel.DrawText(line);
	if (Rebirth_Ready(client))
	{
		Format(line, sizeof(line), "%s is ready (needs level %s)\n \n", name, needed);
	}
	else
	{
		Format(line, sizeof(line), "%s needs level %s\n \n", name, needed);
	}
	panel.DrawText(line);
	panel.DrawText("Resets:");
	panel.DrawText(" ⤷ Your level, counted again from 1");
	panel.DrawText("Stays:");
	panel.DrawText(" ⤷ Lifetime XP and your leaderboard place");
	panel.DrawText(" ⤷ Unlocks, items and currencies");
	panel.DrawText("You get:");
	Format(line, sizeof(line), " ⤷ Career XP %s for good", multiplier);
	panel.DrawText(line);
	panel.DrawText(" ⤷ A Legendary chest for each rebirth\n \n");
	Rebirth_DrawPerks(client, panel);
	panel.DrawItem("Rebirth now", Rebirth_Ready(client) && !g_bRebirthPending[client] ? ITEMDRAW_DEFAULT : ITEMDRAW_DISABLED);
	panel.DrawItem("Read more on the website");
	panel.DrawItem("Close", ITEMDRAW_CONTROL);
	panel.Send(client, Rebirth_InfoHandler, MENU_TIME_FOREVER);
	delete panel;
}

/** "Your perks:" (#756): the bonus now and the next milestone perk. */
static void Rebirth_DrawPerks(int client, Panel panel)
{
	char line[192];
	int credit, luck;
	TitanAPI_GetInt(client, "profile.rebirth.creditPct", credit);
	TitanAPI_GetInt(client, "profile.rebirth.chestLuckPct", luck);
	panel.DrawText("Your perks:");
	if (credit > 0 || luck > 0)
	{
		Format(line, sizeof(line), " ⤷ +%d%% credits, %d%% chest luck", credit, luck);
	}
	else
	{
		Format(line, sizeof(line), " ⤷ From R%d: +1%% credits and chest luck a rebirth", REBIRTH_PERK_FROM);
	}
	panel.DrawText(line);
	for (int i = 0; i < sizeof(g_iRebirthMilestoneAt); i++)
	{
		if (g_iRebirthMilestoneAt[i] > g_iRebirths[client])
		{
			Format(line, sizeof(line), " ⤷ R%d: %s", g_iRebirthMilestoneAt[i], g_sRebirthMilestoneText[i]);
			panel.DrawText(line);
			break;
		}
	}
	panel.DrawText(" ");
}

public int Rebirth_InfoHandler(Menu menu, MenuAction action, int client, int item)
{
	if (action != MenuAction_Select)
	{
		return 0;
	}
	if (item == 1)
	{
		Rebirth_ShowConfirm(client);
	}
	else if (item == 2)
	{
		char url[192];
		Rebirth_SiteUrl(url, sizeof(url));
		Titan_ShowSite(client, "Rebirth", url);
	}
	return 0;
}

static void Rebirth_ShowConfirm(int client)
{
	int next = g_iRebirths[client] + 1;
	char name[TITAN_REBIRTH_NAME], line[192];
	TitanLevel_RebirthName(next, name, sizeof(name));
	Panel panel = new Panel();
	Titan_PanelTitle(panel, "Confirm rebirth\n \n");
	Format(line, sizeof(line), "Take %s now?\nYour level starts over at 1.\nThis cannot be undone.\n \n", name);
	panel.DrawText(line);
	panel.DrawItem("Yes, rebirth");
	panel.DrawItem("No");
	panel.Send(client, Rebirth_ConfirmHandler, 30);
	delete panel;
}

public int Rebirth_ConfirmHandler(Menu menu, MenuAction action, int client, int item)
{
	if (action == MenuAction_Select && item == 1)
	{
		Rebirth_Send(client);
	}
	else if (action == MenuAction_Select && item == 2)
	{
		Rebirth_ShowInfo(client, 0); // "No": back to where the confirm was opened
	}
	return 0;
}

static void Rebirth_Send(int client)
{
	if (g_bRebirthPending[client] || !Economy_IsHuman(client) || !Rebirth_Ready(client))
	{
		return;
	}
	JSONObject payload = new JSONObject();
	payload.SetInt("from", g_iRebirths[client]);
	g_bRebirthPending[client] = TitanAPI_EmitWithCallback(client, TITAN_EV_ECONOMY_REBIRTH, payload, TITAN_EV_ECONOMY_REBIRTH_FLAGS, Rebirth_OnResult, GetClientUserId(client));
	delete payload;
	if (g_bRebirthPending[client])
	{
		Titan_PrintToChat(client, "Sending your rebirth..");
	}
	else
	{
		Titan_PrintToChat(client, "Rebirth is unavailable right now. Nothing changed.");
	}
}

/** Applied: the notice that comes with the answer announces it. Otherwise say why not. */
public void Rebirth_OnResult(TitanEventStatus status, const char[] eventId, const char[] code, JSONObject result, any userid)
{
	int client = GetClientOfUserId(userid);
	if (client == 0)
	{
		return;
	}
	g_bRebirthPending[client] = false;
	if (status == TitanEvent_Applied || status == TitanEvent_Duplicate)
	{
		return;
	}
	if (StrEqual(code, "LEVEL_TOO_LOW"))
	{
		char needed[16];
		Titan_FormatNumber(g_iRebirthNext[client], needed, sizeof(needed));
		Titan_PrintToChat(client, "Your level is too low: the next rebirth needs level %s.", needed);
	}
	else if (StrEqual(code, "REBIRTH_CHANGED"))
	{
		Titan_PrintToChat(client, "Your rebirths changed in the meantime. Type !rebirth to see them again.");
		TitanAPI_RefreshPlayer(client, "profile");
	}
	else if (status == TitanEvent_Rejected)
	{
		Titan_PrintToChat(client, "The rebirth did not go through. Nothing changed. Please try again later.");
	}
	else
	{
		Titan_PrintToChat(client, "Rebirth is unavailable right now. Nothing changed.");
	}
}
