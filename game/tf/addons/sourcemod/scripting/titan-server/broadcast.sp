// titan-server: website broadcasts (legacy titan/global.sp). Server commands
// `sm_ga_chat <text>` and `sm_ga_center <text>` show a message to every player
// who has Global Chat on. The text comes from the website, so it is sanitised
// and printed as an argument, never as a format string. A chat line may hold the
// colour names below as {tags}, and any colour as {#RRGGBB} or {#RRGGBBAA}
// (#1714: players' own name styles, item rarities); every other tag is dropped.

/** Bytes a command may hold: the chat line and its colour tags. */
#define BROADCAST_BYTES 512

/** The titan.tf chat colours a website line uses (all of them: titan-chattag). */
char g_sBroadcastColours[][][] = {
	{"titanblue", "4BDEFF"}, {"titangreen", "CF7336"}, {"titangreen2", "64E765"}, {"titanwhite", "FFFFFF"},
	{"titanlightyellow", "E0DA66"}, {"titanyellow", "FFA600"}, {"titanpurple", "A778EA"}, {"titanpink", "EF4293"}
};

void Broadcast_Init()
{
	RegServerCmd("sm_ga_chat", Command_GlobalChat, "Broadcast a chat message to everyone.");
	RegServerCmd("sm_ga_center", Command_GlobalCenter, "Broadcast a center message to everyone.");
}

public Action Command_GlobalChat(int args)
{
	char message[BROADCAST_BYTES], line[BROADCAST_BYTES];
	GetCmdArgString(message, sizeof(message));
	StripQuotes(message);
	Broadcast_Colour(message, line, sizeof(line));
	int shown = 0;
	for (int client = 1; client <= MaxClients; client++)
	{
		if (Broadcast_Wants(client))
		{
			Titan_PrintLine(client, "\x01", line);
			shown++;
		}
	}
	// As sent, so the log shows the colours too.
	PrintToServer("[broadcast] to %d players: %s", shown, message);
	return Plugin_Handled;
}

public Action Command_GlobalCenter(int args)
{
	char message[254];
	GetCmdArgString(message, sizeof(message));
	StripQuotes(message);
	TitanAPI_SanitizeRemoteText(message, sizeof(message));
	for (int client = 1; client <= MaxClients; client++)
	{
		if (Broadcast_Wants(client))
		{
			PrintCenterText(client, "%s", message);
		}
	}
	return Plugin_Handled;
}

/** A player in the game who did not turn Global Chat off. */
static bool Broadcast_Wants(int client)
{
	if (!IsClientInGame(client) || IsFakeClient(client))
	{
		return false;
	}
	int on;
	return !g_bApi || !TitanAPI_GetSetting(client, "globalChat", on) || on != 0;
}

/** Turns the colour tags of `text` into colour codes; the text between them is sanitised. */
static void Broadcast_Colour(const char[] text, char[] line, int maxlen)
{
	char part[BROADCAST_BYTES], code[12];
	int start = 0;
	int i = 0;
	line[0] = '\0';
	while (text[i] != '\0')
	{
		int tag = text[i] == '{' ? Broadcast_Tag(text[i], code, sizeof(code)) : 0;
		if (tag == 0)
		{
			i++;
			continue;
		}
		Broadcast_Add(text[start], i - start, part, sizeof(part), line, maxlen);
		StrCat(line, maxlen, code);
		i += tag;
		start = i;
	}
	Broadcast_Add(text[start], i - start, part, sizeof(part), line, maxlen);
}

/** Adds the first `length` bytes of `text`, sanitised, to `line`. */
static void Broadcast_Add(const char[] text, int length, char[] part, int partSize, char[] line, int maxlen)
{
	int size = length + 1 < partSize ? length + 1 : partSize;
	strcopy(part, size, text);
	TitanAPI_SanitizeRemoteText(part, partSize);
	StrCat(line, maxlen, part);
}

/** The colour code of the tag `text` starts with, and the tag's length; 0 for no known colour. */
static int Broadcast_Tag(const char[] text, char[] code, int maxlen)
{
	int digits = Broadcast_HexDigits(text);
	if (digits > 0)
	{
		char hex[9];
		strcopy(hex, digits + 1, text[2]);
		FormatEx(code, maxlen, digits == 8 ? "\x08%s" : "\x07%s", hex);
		return digits + 3;
	}
	for (int i = 0; i < sizeof(g_sBroadcastColours); i++)
	{
		int length = strlen(g_sBroadcastColours[i][0]);
		if (strncmp(text[1], g_sBroadcastColours[i][0], length) == 0 && text[length + 1] == '}')
		{
			FormatEx(code, maxlen, "\x07%s", g_sBroadcastColours[i][1]);
			return length + 2;
		}
	}
	return 0;
}
