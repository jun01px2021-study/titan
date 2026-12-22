// titan-players: Discord invite (legacy titan/discord.sp + titan/query.sp:169-175,
// row 107). 20 s after a player's first ever join (`social.discordInvited`
// false) the invite goes to chat and `players.discordInvited` is sent
// (idempotent flag on the server). The same first join gets the chat line that
// points new players to !help (help_guide.sp, #1192).
// #1262: legacy loaded discord.gg in a hidden MOTD: ~3.8 MB and 83 scripts
// (13 MB unpacked) in the game's browser 20 s into a new player's first game,
// and a hidden load replaces whatever the panel holds, so it also closed the
// join welcome page. A chat link costs nothing and opens only when clicked.

static ConVar g_cvDiscordUrl;
static Handle g_hInviteTimer[MAXPLAYERS + 1];

void Discord_Init()
{
	g_cvDiscordUrl = CreateConVar("titan_discord_url", "https://discord.gg/VxPwYfXduh", "Discord invite opened once for new players (\"\" = off)");
}

/** The Discord invite (titan_discord_url), "" when it is off. */
void Discord_GetUrl(char[] url, int maxlen)
{
	g_cvDiscordUrl.GetString(url, maxlen);
}

void Discord_OnDisconnect(int client)
{
	if (g_hInviteTimer[client] != null)
	{
		KillTimer(g_hInviteTimer[client]);
		g_hInviteTimer[client] = null;
	}
}

void Discord_OnPlayerLoaded(int client, bool fromCache)
{
	if (fromCache || g_Player[client].discordInvited || g_hInviteTimer[client] != null)
	{
		return;
	}
	g_hInviteTimer[client] = CreateTimer(20.0, Timer_DiscordInvite, GetClientUserId(client), TIMER_FLAG_NO_MAPCHANGE);
}

public Action Timer_DiscordInvite(Handle timer, int userid)
{
	int client = GetClientOfUserId(userid);
	if (client == 0)
	{
		return Plugin_Stop;
	}
	g_hInviteTimer[client] = null;
	if (g_bApi && !g_Player[client].discordInvited)
	{
		HelpGuide_FirstJoin(client);
	}
	char url[256];
	g_cvDiscordUrl.GetString(url, sizeof(url));
	if (url[0] == '\0' || !g_bApi || g_Player[client].discordInvited)
	{
		return Plugin_Stop;
	}
	PrintToChat(client, "%s Join our Discord: %s%s", CHAT_TAG, C_BLUE, url);
	JSONObject payload = new JSONObject();
	TitanAPI_Emit(client, TITAN_EV_PLAYERS_DISCORD_INVITED, payload, TITAN_EV_PLAYERS_DISCORD_INVITED_FLAGS);
	delete payload;
	g_Player[client].discordInvited = true;
	return Plugin_Stop;
}
