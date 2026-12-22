// titan-api: nothing is earned while the server plays for an AFK player
// (titan-autoplay, titantf/titan#1417). Every event and counter of every
// plugin passes here, so one check covers XP, drops, stats and progress. What
// a player does themselves (chat, settings, purchases, sessions) still goes out.

/**
 * May this event go to the API? `client` 0 is a server event: the players the
 * server plays for are taken out of its payload.
 */
bool Autoplay_AllowEvent(int client, const char[] type, JSONObject payload)
{
	if (client != 0)
	{
		return !Autoplay_IsEarnedType(type) || !TitanAutoplay_Is(client);
	}
	if (payload == null)
	{
		return true;
	}
	StringMap playing = Autoplay_Playing();
	if (playing == null)
	{
		return true;
	}
	bool allowed = Autoplay_StripPayload(type, payload, playing);
	delete playing;
	return allowed;
}

/** SteamID64s the server plays for now, null when there are none. */
static StringMap Autoplay_Playing()
{
	StringMap playing = null;
	for (int client = 1; client <= MaxClients; client++)
	{
		if (g_sSteamId[client][0] == '\0' || !IsClientInGame(client) || !TitanAutoplay_Is(client))
		{
			continue;
		}
		if (playing == null)
		{
			playing = new StringMap();
		}
		playing.SetValue(g_sSteamId[client], client);
	}
	return playing;
}
