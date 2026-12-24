// titan-players: the Titan+ rows of the in-game settings menu (settings.sp).

/** A Titan+ row: the titan-plus command that changes it, else the settings page. */
void Settings_SelectPlus(int client, int def)
{
	if (StrEqual(g_TitanSettings[def].key, "trailType") && CommandExists("sm_ctrail"))
	{
		FakeClientCommand(client, "sm_ctrail %d", TitanSettings_Next(client, def, Settings_Value(client, def)));
	}
	else if (StrEqual(g_TitanSettings[def].key, "customTitle") && CommandExists("sm_tag"))
	{
		// Asks for the new title in chat.
		FakeClientCommand(client, "sm_tag");
	}
	else if (StrContains(g_TitanSettings[def].key, "chatRainbow") == 0 && CommandExists("sm_chatrainbow"))
	{
		// "chatRainbowName" -> "name": switches that part.
		FakeClientCommand(client, "sm_chatrainbow %s", g_TitanSettings[def].key[strlen("chatRainbow")]);
	}
	else
	{
		Motd_OpenSite(client, "/settings/plus");
	}
}
