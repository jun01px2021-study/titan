// titan-chat: chat prefix choice and preview (legacy titan/chat/prefix.sp).
// The !settings → Chat menu of titan-players runs `sm_chatprefix` /
// `sm_chatprefix short`; the choice is stored in the `chatPrefix` setting
// ("-1" off, "0" random, "1".."31"; legacy `leveltiers`). Names and who may
// pick them come from the shared settings list (titan/settings.inc); the chat
// line shows a special tag by the same rule (Format_PrefixAllowed, #729).

void Prefix_Init()
{
	RegConsoleCmd("sm_chatprefix", Command_ChatPrefix, "Cycle your chat prefix (\"short\" toggles short numbers)");
	RegConsoleCmd("sm_prefix", Command_ChatPrefix, "Cycle your chat prefix (\"short\" toggles short numbers)");
	RegConsoleCmd("sm_hidechat", Command_HideChat, "Hide other players' chat messages");
}

/** Legacy titan/chat/hidechat.sp: toggles the `hideChat` setting (applied by Say_Broadcast). */
public Action Command_HideChat(int client, int args)
{
	if (!Chat_IsHuman(client) || !g_bApi)
	{
		return Plugin_Handled;
	}
	Cache_RefreshSettings(client);
	g_Cache[client].hideChat = !g_Cache[client].hideChat;
	TitanAPI_SetSetting(client, "hideChat", g_Cache[client].hideChat ? 1 : 0);
	Chat_Reply(client, g_Cache[client].hideChat ? "Now hiding chat messages." : "No longer hiding chat messages.");
	return Plugin_Handled;
}

/** Label of a prefix choice for menus ("[Level Tier] Chat Prefix"). */
stock void Prefix_Label(int prefix, char[] out, int maxlen)
{
	int def = TitanSettings_Find("chatPrefix");
	int row = TitanSettings_OptionRow(def, prefix);
	if (row == -1)
	{
		row = TitanSettings_OptionRow(def, CHAT_PREFIX_LEVEL_TIER);
	}
	strcopy(out, maxlen, g_TitanSettingOptions[row].label);
}

public Action Command_ChatPrefix(int client, int args)
{
	if (!Chat_IsHuman(client) || !g_bApi)
	{
		return Plugin_Handled;
	}
	Cache_RefreshSettings(client);
	char arg[16];
	GetCmdArg(1, arg, sizeof(arg));
	if (StrEqual(arg, "short", false))
	{
		g_Cache[client].shortPrefix = !g_Cache[client].shortPrefix;
		TitanAPI_SetSetting(client, "shortChatPrefix", g_Cache[client].shortPrefix ? 1 : 0);
	}
	else
	{
		int prefix = TitanSettings_Next(client, TitanSettings_Find("chatPrefix"), g_Cache[client].prefix);
		g_Cache[client].prefix = prefix;
		char value[8];
		IntToString(prefix, value, sizeof(value));
		TitanAPI_SetSettingString(client, "chatPrefix", value);
		if (prefix >= 0)
		{
			TitanAPI_SetSetting(client, "levelTiers", prefix);
		}
	}
	Prefix_Preview(client);
	return Plugin_Handled;
}

/** "Your chat messages will look like this." + the special-tag explanation (legacy Client_UpdateChatPrefixMessage). */
void Prefix_Preview(int client)
{
	char name[CHAT_MAX_FORMATTED], label[32], color[16], line[CHAT_MAX_FORMATTED];
	Format_ChatName(client, name, sizeof(name), true);
	Prefix_Label(g_Cache[client].prefix, label, sizeof(label));
	if (g_Cache[client].chatDye[0] != '\0')
	{
		Format(color, sizeof(color), "\x07%s", g_Cache[client].chatDye);
	}
	else
	{
		strcopy(color, sizeof(color), C_WHITE);
	}
	bool rainbow = g_Cache[client].rainbowMessage;
	FormatEx(line, sizeof(line), "\x01%s : %s%sYour chat messages will look like this.%s %s(%s)", name, rainbow ? RAINBOW_OPEN_TEXT : "", color,
		rainbow ? RAINBOW_CLOSE_TEXT : "", C_GREY, label);
	// Titan_PrintNamed sends one message, so the colours must fit in one.
	Rainbow_Paint(line, TITAN_CHAT_LINE_BYTES);
	Titan_PrintNamed(client, "%s", line);
	Prefix_SpecialMessage(client);
}

static void Prefix_Special(int client, bool eligible, const char[] tag, const char[] requirement, const char[] reason)
{
	if (eligible)
	{
		PrintToChat(client, "\x01%sYou are eligible for this special tag as %s.", C_GREY, reason);
	}
	else
	{
		PrintToChat(client, "\x01%sThis is a special tag. It will appear as %s %sif %s.", C_GREY, tag, C_GREY, requirement);
	}
}

static void Prefix_SpecialMessage(int client)
{
	switch (g_Cache[client].prefix)
	{
		case 19: Prefix_Special(client, g_Cache[client].youtube[0] != '\0', "\x07FF0000YouTuber",
			"you are approved as a YouTube creator on titan.tf",
			"you have been approved as a creator on titan.tf");
		case 20: Prefix_Special(client, g_Cache[client].twitch[0] != '\0', "\x079147ffTwitch Streamer",
			"you are approved as a Twitch streamer on titan.tf",
			"you have been approved as a creator on titan.tf");
		case 21: Prefix_Special(client, Format_PrefixAllowed(client, 21),
			CHAT_PLUS_TAG, "you have an active Titan Plus subscription", "you have Titan Plus or are on the staff team");
		case 22: Prefix_Special(client, Format_PrefixAllowed(client, 22),
			"\x07CF7336Staff", "you are a member of the staff team", "you are a staff member");
		case 23: Prefix_Special(client, Format_PrefixAllowed(client, 23),
			"\x073A9C30Mod", "you are a moderator", "you are a moderator or higher");
		case 24: Prefix_Special(client, Format_PrefixAllowed(client, 24),
			"\x078a45eeAdmin", "you are an admin", "you are an admin or higher");
		case 25: Prefix_Special(client, Format_PrefixAllowed(client, 25),
			"\x074bdeffDeveloper", "you are a developer", "you are a developer");
		case 26: Prefix_Special(client, g_Cache[client].contributor,
			CHAT_CONTRIBUTOR_TAG, "you have contributed to titan.tf on GitHub",
			"you are a titan.tf contributor");
	}
}
