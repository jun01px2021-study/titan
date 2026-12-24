// titan-hop: the panel before a hop: what the server is, then Join. Back goes to
// the list the player came from (menu.sp Menu_Return).

static char s_sConfirmId[MAXPLAYERS + 1][32];

void Confirm_ResetClient(int client)
{
	s_sConfirmId[client][0] = '\0';
}

/** Confirm panel: map, players, region, then 1 Join, 8 Back and 0 Exit. */
void Menu_Confirm(int client, const char[] id)
{
	HopServer server;
	if (!Cache_FindServer(id, server))
	{
		Titan_PrintToChat(client, "That server is no longer listed.");
		Menu_Return(client);
		return;
	}
	strcopy(s_sConfirmId[client], sizeof(s_sConfirmId[]), id);
	Panel panel = new Panel();
	char line[160];
	char tag[24];
	Hop_RegionTag(server, tag, sizeof(tag));
	Format(line, sizeof(line), "Join this server?\n%s%s", tag, server.name);
	Titan_PanelTitle(panel, line);
	Format(line, sizeof(line), "Map: %s", server.map);
	panel.DrawText(line);
	if (server.bots > 0)
	{
		Format(line, sizeof(line), "Players: %d/%d (+%d %s)", server.players, server.slots, server.bots,
			server.bots == 1 ? "bot" : "bots");
	}
	else
	{
		Format(line, sizeof(line), "Players: %d/%d", server.players, server.slots);
	}
	panel.DrawText(line);
	Format(line, sizeof(line), "Region: %s", server.regionName);
	panel.DrawText(line);
	if (server.locked)
	{
		panel.DrawText("The game asks for its password.");
	}
	panel.DrawText(" ");
	panel.DrawItem("Join");
	TitanMenu_PageEnd(panel, true, false);
	panel.Send(client, Menu_ConfirmHandler, 30);
	delete panel;
}

public int Menu_ConfirmHandler(Menu menu, MenuAction action, int client, int item)
{
	if (action != MenuAction_Select || !Hop_IsHuman(client))
	{
		return 0;
	}
	if (item == TITAN_MENU_KEY_BACK)
	{
		Menu_Return(client);
		return 0;
	}
	if (item != 1)
	{
		return 0;
	}
	HopServer server;
	if (!Cache_FindServer(s_sConfirmId[client], server))
	{
		Titan_PrintToChat(client, "That server is no longer listed.");
	}
	else if (!server.online)
	{
		Titan_PrintToChat(client, "That server just went offline.");
	}
	else if (server.full)
	{
		Titan_PrintToChat(client, "That server just filled up.");
	}
	else if (server.here)
	{
		Titan_PrintToChat(client, "You are already on this server.");
	}
	else
	{
		Join_ConnectTo(client, server.name, server.address);
	}
	return 0;
}
