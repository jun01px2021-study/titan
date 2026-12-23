// titan-chattag: one chat tag for every plugin (titantf/titan#664).
//
// Stock and third-party plugins write "[SM] " (Ultimate Mapchooser "[UMC] ", the old titan ones "[Titan] " or
// "Titan.TF | ") in their own code, so the text is changed on its way to the players: a chat line that starts
// with one of those tags starts with "titan.tf | " instead (TITAN_TAG). It also turns the {titan...} colour
// names of the phrase files into colours (titantf/titan#682). Centre text gets the tag without colours.
// Only chat and centre messages change: server log, error log and console keep "[SM]", scripts read it
// there. Player chat is left alone, and a line without a tag stays without one.
// The players named in those lines get their name loadout, as in normal chat (#1729): titan-chattag/names.sp.
// A hex colour at the very end of a chat line is dropped: the game shows it as text (#1127, a level line
// read "Season Lvl 114FFFFFF"), and with nothing after it the colour does nothing anyway.
//
// A message cannot be changed in its hook, nor a new one sent from there. So the line is blocked and
// sent again in the next frame; chat lines that follow in the same frame wait too, so the order stays.
//
// Centre text stays up (#1099): TF2 drops a centre line after about a second, before players can read an
// sm_csay, a supply drop or a map vote. Each player's last centre line is sent again every CENTRE_REPEAT
// seconds until CENTRE_HOLD seconds after it came; a newer centre line takes its place, an empty one ends it.
// No plugin's centre text is cleared by this one.
#pragma semicolon 1
#pragma newdecls required
#include <sourcemod>
#include <titan/version>
#include <titan/common/tag>
#undef REQUIRE_PLUGIN
#include <titan/chat>
#define REQUIRE_PLUGIN

#define MAX_DATA 255     // bytes of one user message (engine limit)
#define TEXT_MAX 512
#define HUD_PRINTCENTER 4
#define HUD_PRINTTALK 3
#define CENTRE_HOLD 6.0     // seconds a centre line stays on screen
#define CENTRE_REPEAT 0.25  // seconds between the repeats, well inside the game's own fade

/** The titan.tf chat colours by their old names. */
char g_sColours[][][] = {
	{"titanblue", "4BDEFF"}, {"titanblue2", "26A5CF"}, {"titangreen", "CF7336"}, {"titangreen2", "64E765"},
	{"titanlightgreen", "90BD90"}, {"titangrey", "C8CBC2"}, {"titanwhite", "FFFFFF"}, {"titanorange", "CF7336"},
	{"titanlightyellow", "E0DA66"}, {"titanyellow", "FFA600"}, {"titanpurple", "A778EA"}, {"titanpink", "EF4293"},
	{"titanred", "E76464"}, {"titanred2", "DF2E3E"}
};

/** The tags players must not see, and our own one (a phrase can have it behind a plugin's "[SM] ").
 *  "[UMC]": Ultimate Mapchooser, Multi-Mod's map vote, nominate and rtv (titantf/titan#682). "[SF2]": Slender
 *  Fortress. "[titan:names]": TITAN_TAG_NAMES. Ours are first: OWN_TAGS of them, whose lines style their names. */
#define OWN_TAGS 2
char g_sTags[][] = {"[titan.tf]", "titan.tf |", "[titan]", "[titan:names]", "[SM]", "[UMC]", "[SF2]"};

/** The tags of other people's plugins. Only in a plugin's own line (TextMsg): in SayText2 it can be a player's name. */
char g_sOtherTags[][] = {
	"[RTD]", "[AOT]", "[GIA]", "[TF2Items GiveWeapon]", "[TF2Items]", "[Edict Limiter]", "[Sheen]", "[SSH]",
	"[Super Spray Handler]", "[TrailGun]", "[TF2 Competitive Fixes]", "[Gravestones]", "[FIREWORKS]", "[Friendly]",
	"[CW3]", "[Custom Weapons 3]", "[Machine Attacks]", "[ma-weapon-bans]", "[PM_Cube]", "[PORTALMOD]", "[TF2x100]",
	"[Amplifier]"
};

#include "titan-chattag/names.sp"

enum struct Line
{
	UserMsg id;
	int flags;
	int count;
	int users[MAXPLAYERS + 1];
	int size;
	char data[MAX_DATA + 1];
}

UserMsg g_TextMsg;
UserMsg g_SayText2;
ArrayList g_hQueue;
bool g_bSending;

/** Each player's last centre text (TextMsg bytes) and until when it is sent again. */
char g_sCentre[MAXPLAYERS + 1][MAX_DATA + 1];
int g_iCentreSize[MAXPLAYERS + 1];
float g_fCentreUntil[MAXPLAYERS + 1];

public Plugin myinfo =
{
	name        = "Titan Chat Tag",
	author      = "titan.tf",
	description = "Plugin chat lines with a tag start with titan.tf |",
	version     = TITAN_VERSION,
	url         = "https://titan.tf"
};

public void OnPluginStart()
{
	g_hQueue = new ArrayList(sizeof(Line));
	g_TextMsg = GetUserMessageId("TextMsg");
	g_SayText2 = GetUserMessageId("SayText2");
	HookUserMessage(g_TextMsg, OnChatMessage, true);
	HookUserMessage(g_SayText2, OnChatMessage, true);
	CreateTimer(CENTRE_REPEAT, Timer_Centre, _, TIMER_REPEAT);
}

public void OnMapEnd()
{
	g_hQueue.Clear();
	for (int client = 1; client <= MaxClients; client++)
	{
		g_fCentreUntil[client] = 0.0;
	}
}

public void OnClientDisconnect(int client)
{
	g_fCentreUntil[client] = 0.0;
}

/** TextMsg: byte place, string text, 4 strings. SayText2: byte author, byte chat, string text[, 4 strings]. */
public Action OnChatMessage(UserMsg id, BfRead msg, const int[] players, int playersNum, bool reliable, bool init)
{
	if (g_bSending)
	{
		return Plugin_Continue;
	}
	Line line;
	line.id = id;
	while (msg.BytesLeft > 0 && line.size < MAX_DATA)
	{
		line.data[line.size++] = view_as<char>(msg.ReadByte());
	}
	int start = id == g_TextMsg ? 1 : 2;
	if (id == g_TextMsg && line.data[0] != HUD_PRINTTALK && line.data[0] != HUD_PRINTCENTER)
	{
		return Plugin_Continue;
	}
	bool changed = Rewrite(line, start);
	if (id == g_TextMsg && line.data[0] == HUD_PRINTCENTER)
	{
		Centre_Hold(line, players, playersNum);
	}
	if (!changed && g_hQueue.Length == 0)
	{
		return Plugin_Continue;
	}
	line.flags = (reliable ? USERMSG_RELIABLE : 0) | (init ? USERMSG_INITMSG : 0);
	for (int i = 0; i < playersNum; i++)
	{
		line.users[line.count++] = GetClientUserId(players[i]);
	}
	if (g_hQueue.Length == 0)
	{
		RequestFrame(Frame_Send);
	}
	g_hQueue.PushArray(line);
	return Plugin_Handled;
}

void Frame_Send()
{
	Line line;
	int players[MAXPLAYERS + 1];
	g_bSending = true;
	for (int i = 0; i < g_hQueue.Length; i++)
	{
		g_hQueue.GetArray(i, line);
		int count;
		for (int p = 0; p < line.count; p++)
		{
			int client = GetClientOfUserId(line.users[p]);
			if (client && IsClientInGame(client))
			{
				players[count++] = client;
			}
		}
		BfWrite msg = count ? view_as<BfWrite>(StartMessageEx(line.id, players, count, line.flags)) : null;
		if (msg == null)
		{
			continue;
		}
		for (int b = 0; b < line.size; b++)
		{
			msg.WriteByte(line.data[b]);
		}
		EndMessage();
	}
	g_bSending = false;
	g_hQueue.Clear();
}

/** Keeps the centre line (as the players get it) to send again; an empty or blank one ends the last. */
void Centre_Hold(Line line, const int[] players, int playersNum)
{
	int at = 1;
	while (line.data[at] == ' ' || line.data[at] == '\n')
	{
		at++;
	}
	float until = line.data[at] == '\0' ? 0.0 : GetEngineTime() + CENTRE_HOLD;
	for (int i = 0; i < playersNum; i++)
	{
		int client = players[i];
		g_fCentreUntil[client] = until;
		g_iCentreSize[client] = line.size;
		for (int b = 0; b < line.size; b++)
		{
			g_sCentre[client][b] = line.data[b];
		}
	}
}

/** Sends each held centre line again to its player, past this plugin's own hook. */
public Action Timer_Centre(Handle timer)
{
	float now = GetEngineTime();
	int players[1];
	g_bSending = true;
	for (int client = 1; client <= MaxClients; client++)
	{
		if (g_fCentreUntil[client] <= now || !IsClientInGame(client) || IsFakeClient(client))
		{
			continue;
		}
		players[0] = client;
		BfWrite msg = view_as<BfWrite>(StartMessageEx(g_TextMsg, players, 1, 0));
		if (msg == null)
		{
			continue;
		}
		for (int b = 0; b < g_iCentreSize[client]; b++)
		{
			msg.WriteByte(g_sCentre[client][b]);
		}
		EndMessage();
	}
	g_bSending = false;
	return Plugin_Continue;
}

/** Puts the tag and the colours in the text at `start`; false when the line is right as it is. */
bool Rewrite(Line line, int start)
{
	char text[TEXT_MAX];
	int length = strlen(line.data[start]);
	// "#...": the game's own text, also the players' chat ("#TF_Chat_All").
	if (start + length >= line.size || line.data[start] == '#')
	{
		return false;
	}
	// Centre text ("[UMC] Next Map: ...") has no colours: only its tag changes.
	bool centre = line.id == g_TextMsg && line.data[0] == HUD_PRINTCENTER;
	bool coloured = AddColours(line.data[start], text, sizeof(text)) && !centre;
	if (centre)
	{
		strcopy(text, sizeof(text), line.data[start]);
	}
	int body = SkipTags(text, line.id == g_TextMsg);
	if (body == 0 && line.id == g_TextMsg && !centre)
	{
		body = SayBody(text);
	}
	// Nothing to tag (SayText2 without a tag can be a player's words): only an end colour may go.
	bool asIs = body == 0 && (centre || !coloured || line.id == g_SayText2);

	// What follows the text (the empty parameters of TextMsg) stays.
	char tail[MAX_DATA + 1];
	int rest = start + length + 1;
	int tailSize = line.size - rest;
	for (int i = 0; i < tailSize; i++)
	{
		tail[i] = line.data[rest + i];
	}

	char result[TEXT_MAX];
	int room = MAX_DATA - start - 1 - tailSize;
	if (asIs)
	{
		strcopy(result, sizeof(result), line.data[start]);
	}
	else if (body == 0)
	{
		strcopy(result, sizeof(result), text[0] < ' ' ? "" : "\x01");
		StrCat(result, sizeof(result), text);
	}
	else
	{
		char colour[10];
		body = LastColour(text, body, colour, sizeof(colour));
		FormatEx(result, sizeof(result), "%s%s%s", TITAN_TAG, colour, text[body]);
		if (centre)
		{
			FormatEx(result, sizeof(result), "%s%s", TITAN_TAG_PLAIN, text[body]);
		}
		else if (g_bPlainNames)
		{
			Names_Put(result, sizeof(result), text, body, colour, room);
		}
		if (strlen(result) > room && !centre)
		{
			FormatEx(result, sizeof(result), "\x01%s%s%s", TITAN_TAG_PLAIN, colour, text[body]);
		}
	}
	DropEndColour(result);
	Cut(result, room);
	if (StrEqual(result, line.data[start]))
	{
		return false;
	}

	line.size = start + strcopy(line.data[start], MAX_DATA + 1 - start, result) + 1;
	for (int i = 0; i < tailSize; i++)
	{
		line.data[line.size++] = tail[i];
	}
	return true;
}

/** Copies the text with "{titanblue}" and the like as "\x074BDEFF"; true when there was one. */
bool AddColours(const char[] from, char[] to, int maxlength)
{
	strcopy(to, maxlength, from);
	if (StrContains(from, "{titan", false) == -1)
	{
		return false;
	}
	char name[24], code[10];
	int replaced;
	for (int i = 0; i < sizeof(g_sColours); i++)
	{
		FormatEx(name, sizeof(name), "{%s}", g_sColours[i][0]);
		FormatEx(code, sizeof(code), "\x07%s", g_sColours[i][1]);
		replaced += ReplaceString(to, maxlength, name, code, false);
	}
	return replaced > 0;
}

/** Bytes of the colour code at the start of the text, 0 when there is none. */
int ColourSize(const char[] text)
{
	switch (text[0])
	{
		case 0x01, 0x02, 0x03, 0x04, 0x05, 0x06: return 1;
		case 0x07: return HexDigits(text[1], 6) ? 7 : 1;
		case 0x08: return HexDigits(text[1], 8) ? 9 : 1;
	}
	return 0;
}

bool HexDigits(const char[] text, int count)
{
	for (int i = 0; i < count; i++)
	{
		if (!IsCharNumeric(text[i]) && !(text[i] >= 'a' && text[i] <= 'f') && !(text[i] >= 'A' && text[i] <= 'F'))
		{
			return false;
		}
	}
	return true;
}

/** Where the text goes on after its tag, or after several ("[SM] titan.tf | "); 0 when it has none.
 *  `others`: also after a tag of g_sOtherTags. */
int SkipTags(const char[] text, bool others)
{
	int end, at;
	g_bPlainNames = false;
	g_iNamesEnd = TEXT_MAX;
	for (;;)
	{
		int size;
		// "\x03" is a player's team colour: what follows is their name, not a tag.
		while (text[at] != 0x03 && ((size = ColourSize(text[at])) > 0 || (end && text[at] == ' ')))
		{
			at += size ? size : 1;
		}
		int tag = -1;
		int tagSize;
		for (int i = 0; i < sizeof(g_sTags) && tag == -1; i++)
		{
			if (strncmp(text[at], g_sTags[i], strlen(g_sTags[i]), false) == 0)
			{
				tag = i;
				tagSize = strlen(g_sTags[i]);
			}
		}
		for (int i = 0; others && i < sizeof(g_sOtherTags) && tag == -1; i++)
		{
			if (strncmp(text[at], g_sOtherTags[i], strlen(g_sOtherTags[i]), false) == 0)
			{
				tag = sizeof(g_sTags) + i;
				tagSize = strlen(g_sOtherTags[i]);
			}
		}
		if (tag == -1)
		{
			return end;
		}
		g_bPlainNames = g_bPlainNames || tag >= OWN_TAGS;
		at += tagSize;
		end = at;
	}
}

/** Skips the spaces and colours after the tag; keeps the last colour unless it only resets or is white. */
int LastColour(const char[] text, int at, char[] colour, int maxlength)
{
	int size;
	while ((size = ColourSize(text[at])) > 0 || text[at] == ' ')
	{
		if (size)
		{
			strcopy(colour, size + 1 < maxlength ? size + 1 : maxlength, text[at]);
		}
		at += size ? size : 1;
	}
	if (colour[0] == 0x01 || StrEqual(colour, TITAN_TAG_TEXT_COLOR, false))
	{
		colour[0] = '\0';
	}
	return at;
}

/** Removes the hex colours ("\x07FFFFFF", "\x08FFFFFFFF") the text ends with, unless it is only colours. */
void DropEndColour(char[] text)
{
	int at, end;
	while (text[at] != '\0')
	{
		int size = text[at] == 0x07 || text[at] == 0x08 ? ColourSize(text[at]) : 0;
		if (size > 1)
		{
			at += size;
			continue;
		}
		end = ++at;
	}
	if (end > 0)
	{
		text[end] = '\0';
	}
}

/** Cuts the text to `room` bytes, not inside a colour code or a UTF-8 character. */
void Cut(char[] text, int room)
{
	int at, size;
	while (text[at] != '\0')
	{
		size = ColourSize(text[at]);
		if (!size)
		{
			size = IsCharMB(text[at]);
		}
		if (!size)
		{
			size = 1;
		}
		if (at + size > room)
		{
			text[at] = '\0';
			return;
		}
		at += size;
	}
}
