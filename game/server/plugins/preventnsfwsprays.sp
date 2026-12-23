// Prevent NSFW Sprays: a player's first spray opens the spray rules, sprays work after "I agree".
// Nanochip's plugin (1.00) in the old Titan build, with its two chat lines under the titan.tf tag (#1729).
// The answer is kept in the cookie "preventnsfw", which titan-cosmetics reads too (choices.sp).
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>
#include <sdktools>
#include <clientprefs>
#include <titan/common/tag>

bool g_bUnderstood[MAXPLAYERS + 1];
Cookie g_hCookie;

public Plugin myinfo =
{
	name = "Prevent NSFW Sprays",
	author = "Nanochip",
	description = "Helps prevent NSFW sprays.",
	version = "1.01",
	url = "https://steamcommunity.com/id/xNanochip"
};

public void OnPluginStart()
{
	AddTempEntHook("Player Decal", OnClientSpray);
	g_hCookie = new Cookie("preventnsfw", "Prevent NSFW Sprays Cookie", CookieAccess_Private);
	for (int i = 1; i <= MaxClients; i++)
	{
		if (IsClientInGame(i) && AreClientCookiesCached(i))
		{
			OnClientCookiesCached(i);
		}
	}
}

public void OnClientCookiesCached(int client)
{
	char info[16];
	g_hCookie.Get(client, info, sizeof(info));
	g_bUnderstood[client] = StrEqual(info, "true");
}

public void OnClientDisconnect(int client)
{
	g_bUnderstood[client] = false;
}

public Action OnClientSpray(const char[] te_name, const int[] players, int numClients, float delay)
{
	int client = TE_ReadNum("m_nPlayer");
	if (client < 1 || client > MaxClients || !IsClientInGame(client))
	{
		return Plugin_Continue;
	}
	if (!IsClientAuthorized(client) || IsFakeClient(client))
	{
		return Plugin_Handled;
	}
	if (g_bUnderstood[client])
	{
		return Plugin_Continue;
	}
	Panel panel = new Panel();
	panel.SetTitle("Before you can spray, you must agree to our content rules:");
	panel.DrawText(" ");
	panel.DrawText("Pornographic, hate speech, and real life gore, death, \nor abuse content (eg. sprays) is prohibited.");
	panel.DrawText(" ");
	panel.DrawText("By selecting 'I agree' below, I understand and agree \nto the spray rules otherwise I will be banned.");
	panel.DrawText(" ");
	panel.DrawItem("I agree", ITEMDRAW_CONTROL);
	panel.DrawItem("I do not agree", ITEMDRAW_CONTROL);
	panel.Send(client, Panel_Rules, 20);
	delete panel;
	return Plugin_Handled;
}

public int Panel_Rules(Menu menu, MenuAction action, int client, int item)
{
	if (action != MenuAction_Select)
	{
		return 0;
	}
	ClientCommand(client, "playgamesound \"ui\\panel_close.wav\"");
	if (item == 1)
	{
		g_bUnderstood[client] = true;
		g_hCookie.Set(client, "true");
		PrintToChat(client, "%sThank you for agreeing to our spray rules. You can spray now.", TITAN_TAG);
	}
	else if (item == 2)
	{
		PrintToChat(client, "%sYou cannot spray until you select 'I agree'. Questions about the spray rules: #help on https://titan.tf/discord", TITAN_TAG);
	}
	return 0;
}
