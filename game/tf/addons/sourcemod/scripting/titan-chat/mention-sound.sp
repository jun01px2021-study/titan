// titan-chat: who hears the sound of a mention (titantf/titan#2013).
//
// A mentioned player hears their own mention sound, played by titan-effects to
// them alone and only when mentions.sp tells them, so at most once every
// MENTIONS_TELL_SECONDS. The API's answer about the line lists who hears it
// (`hear`): nobody who blocked the author. Without an answer there is no sound.

/** Players told by the last line of an author, who may hear their sound: [author][player]. */
bool g_bMentionSound[MAXPLAYERS + 1][MAXPLAYERS + 1];

/** The mention sound of a player who was just told, heard by them alone. */
void Mentions_Sound(int client)
{
	if (GetFeatureStatus(FeatureType_Native, "TitanEffects_PlayMentionSound") == FeatureStatus_Available)
	{
		TitanEffects_PlayMentionSound(client);
	}
}

/** Before a new line of an author: nobody was told by it yet. */
void Mentions_ForgetSounds(int author)
{
	for (int i = 1; i <= MaxClients; i++)
	{
		g_bMentionSound[author][i] = false;
	}
}

/**
 * Plays the sounds of a line that was just printed: for the players it told,
 * whom the API lists and who read the author. A !gc line only reaches players
 * who read the global chat.
 */
void Mentions_PlaySounds(int author, bool global, JSONObject answer)
{
	JSONArray hear = answer.HasKey("hear") ? view_as<JSONArray>(answer.Get("hear")) : null;
	for (int i = 0; hear != null && i < hear.Length; i++)
	{
		char steamId[32];
		if (!hear.GetString(i, steamId, sizeof(steamId)))
		{
			continue;
		}
		int target = TitanAPI_FindClientBySteamId64(steamId);
		if (Chat_IsHuman(target) && g_bMentionSound[author][target] && !g_Cache[target].hideChat
			&& (!global || g_Cache[target].globalChat) && !IsClientMuted(target, author))
		{
			Mentions_Sound(target);
		}
	}
	delete hear;
	Mentions_ForgetSounds(author);
}

/** A player left: the next one in the slot has nothing to hear. */
void Mentions_ForgetPlayer(int client)
{
	Mentions_ForgetSounds(client);
	for (int i = 1; i <= MaxClients; i++)
	{
		g_bMentionSound[i][client] = false;
	}
}
