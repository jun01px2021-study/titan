// Player names in the lines of stock and third-party plugins (titantf/titan#1729): "[SM] Bob wants to rock the
// vote" shows Bob's name loadout (title, tags, name colours), as in normal chat. One place for every plugin:
// titan-chattag sees each line on its way to the players and puts the styled name (TitanChat_StyledName) where
// the plain one is. Our own plugins style their names themselves, so a line with our tag is left alone; one
// with plain names starts with TITAN_TAG_NAMES.
// Only the names of people in the game count, whole and in the same case. When a line has no room, the names lose
// colours first, then they are plain in the team colour: a line is never cut for a name.
// The server log gets each retagged line once, with the plain names.

#define NAMES_MAX 4         // names changed in one line
#define NAMES_SHORT 3       // a shorter name needs a colour in front of it: "a" is also a word
#define NAMES_STEP 16       // bytes each name loses per try when the line has no room
#define NAMES_PLAIN_MAX 152 // MAX_NAME_LENGTH and a colour

/** Set by SkipTags: the line has another plugin's tag, so its names are plain. */
bool g_bPlainNames;
/** Set by SkipTags and SayBody: from here on the text is a player's own words, without names to change. */
int g_iNamesEnd;

char g_sPlayers[MAXPLAYERS + 1][MAX_NAME_LENGTH];
int g_iNamesTick = -1;
int g_iNamesLogTick = -1;

/** The names found in a line: whose, where (with the colours in front of it), and what comes in their place. */
int g_iNameFrom[NAMES_MAX];
int g_iNameTo[NAMES_MAX];
char g_sNameStyled[NAMES_MAX][TITAN_CHAT_NAME_BYTES];
char g_sNamePlain[NAMES_MAX][NAMES_PLAIN_MAX];

/** The last line and its result: a line to everybody comes once for each player. */
char g_sNamesText[TEXT_MAX];
char g_sNamesResult[TEXT_MAX];
int g_iNamesRoom;

/** Stock sm_say, sm_chat and sm_psay ("\x04(ALL) Bob: \x01text") have no tag. Where their text goes on after ours:
 *  "(ALL)" goes, "(ADMINS)" and "(Private to Bob)" say who reads it and stay. 0 for every other line. */
int SayBody(const char[] text)
{
	if (text[0] != 0x04 || text[1] != '(')
	{
		return 0;
	}
	int words = StrContains(text, ": \x01");
	if (words == -1)
	{
		return 0;
	}
	int body;
	if (strncmp(text[1], "(ALL) ", 6) == 0)
	{
		body = 7;
	}
	else if (strncmp(text[1], "(ADMINS) ", 9) == 0 || strncmp(text[1], "(TO ADMINS) ", 12) == 0
		|| strncmp(text[1], "(Private to ", 12) == 0)
	{
		body = 1;
	}
	g_bPlainNames = body > 0;
	g_iNamesEnd = words;
	return body;
}

/** Writes the tagged line with styled names to `result`; leaves it as it is when there is no name, or no room. */
void Names_Put(char[] result, int maxlength, const char[] text, int body, const char[] colour, int room)
{
	int tick = GetGameTickCount();
	if (tick != g_iNamesTick)
	{
		Names_Read();
	}
	else if (room == g_iNamesRoom && StrEqual(text, g_sNamesText))
	{
		if (g_sNamesResult[0] != '\0')
		{
			strcopy(result, maxlength, g_sNamesResult);
		}
		return;
	}
	g_iNamesTick = tick;
	g_iNamesRoom = room;
	strcopy(g_sNamesText, sizeof(g_sNamesText), text);
	g_sNamesResult[0] = '\0';

	int count = Names_Find(text, body, colour[0] != '\0');
	char line[TEXT_MAX];
	if (count == 0)
	{
		if (tick != g_iNamesLogTick)
		{
			g_iNamesLogTick = tick;
			strcopy(line, sizeof(line), result);
			Names_Strip(line);
			LogMessage("Chat line: \"%s\" (no names, %d of %d bytes)", line, strlen(result), room);
		}
		return;
	}
	int styled;
	for (int limit = TITAN_CHAT_NAME_BYTES; ; limit -= NAMES_STEP)
	{
		if (limit < 0)
		{
			limit = 0;
		}
		styled = Names_Build(line, sizeof(line), text, body, colour, count, limit);
		if (strlen(line) <= room)
		{
			break;
		}
		if (limit == 0)
		{
			return;
		}
	}
	strcopy(g_sNamesResult, sizeof(g_sNamesResult), line);
	strcopy(result, maxlength, line);
	if (tick != g_iNamesLogTick)
	{
		g_iNamesLogTick = tick;
		int bytes = strlen(line);
		Names_Build(line, sizeof(line), text, body, colour, count, 0);
		Names_Strip(line);
		LogMessage("Chat line: \"%s\" (%d of %d names in their chat style, %d of %d bytes)", line, styled, count, bytes, room);
	}
}

/** The names of the people in the game, empty for bots and free slots. */
void Names_Read()
{
	for (int client = 1; client <= MaxClients; client++)
	{
		g_sPlayers[client][0] = '\0';
		if (IsClientInGame(client) && !IsFakeClient(client))
		{
			GetClientName(client, g_sPlayers[client], sizeof(g_sPlayers[]));
		}
	}
}

/** Finds the names in the text from `body` on; how many. `coloured`: a colour stood in front of `body`. */
int Names_Find(const char[] text, int body, bool coloured)
{
	int count;
	int at = body;
	int from = coloured ? body : -1; // where the colours right in front of `at` start
	bool edge = true;                // a name can start here
	while (text[at] != '\0' && at < g_iNamesEnd && count < NAMES_MAX)
	{
		int size = ColourSize(text[at]);
		if (size > 0)
		{
			if (from == -1)
			{
				from = at;
			}
			at += size;
			edge = true;
			continue;
		}
		int client = edge ? Names_At(text[at], from != -1) : 0;
		if (client > 0)
		{
			g_iNameFrom[count] = from == -1 ? at : from;
			at += strlen(g_sPlayers[client]);
			g_iNameTo[count] = at;
			Names_Style(count, client);
			count++;
			from = -1;
			edge = false;
			continue;
		}
		edge = !Names_IsWord(text[at]);
		from = -1;
		at++;
	}
	return count;
}

/** The player whose whole name the text starts with, the longest one; 0 for none. */
int Names_At(const char[] text, bool coloured)
{
	int found, longest;
	for (int client = 1; client <= MaxClients; client++)
	{
		if (g_sPlayers[client][0] == '\0' || g_sPlayers[client][0] != text[0])
		{
			continue;
		}
		int size = strlen(g_sPlayers[client]);
		if (size > longest && (coloured || size >= NAMES_SHORT) && strncmp(text, g_sPlayers[client], size) == 0
			&& !Names_IsWord(text[size]) && IsClientInGame(client))
		{
			found = client;
			longest = size;
		}
	}
	return found;
}

bool Names_IsWord(int letter)
{
	return (letter >= 'a' && letter <= 'z') || (letter >= 'A' && letter <= 'Z') || (letter >= '0' && letter <= '9')
		|| letter == '_';
}

/** Keeps the two ways to write this player: the name loadout, and the plain name in the team colour. */
void Names_Style(int index, int client)
{
	char team[8];
	switch (GetClientTeam(client))
	{
		case 2: strcopy(team, sizeof(team), "\x07FF4040");
		case 3: strcopy(team, sizeof(team), "\x0799CCFF");
		default: strcopy(team, sizeof(team), "\x07CCCCCC");
	}
	char name[MAX_NAME_LENGTH];
	Titan_CleanClientName(client, name, sizeof(name));
	FormatEx(g_sNamePlain[index], sizeof(g_sNamePlain[]), "%s%s", team, name);
	TitanChat_StyledName(client, g_sNameStyled[index], sizeof(g_sNameStyled[]), team);
}

/** The tagged line with every name in at most `limit` bytes; how many names kept their style. */
int Names_Build(char[] line, int maxlength, const char[] text, int body, const char[] colour, int count, int limit)
{
	int styled;
	int at = body;
	// The colour in front of the first name goes with it.
	FormatEx(line, maxlength, "%s%s", TITAN_TAG, g_iNameFrom[0] == body ? "" : colour);
	char name[TITAN_CHAT_NAME_BYTES];
	char part[TEXT_MAX];
	for (int i = 0; i < count; i++)
	{
		strcopy(part, g_iNameFrom[i] - at + 1, text[at]);
		StrCat(line, maxlength, part);
		strcopy(name, sizeof(name), g_sNameStyled[i]);
		if (limit > 0)
		{
			Titan_FitStyled(name, limit < sizeof(name) ? limit : sizeof(name));
		}
		// Never a name without its last letters: then the plain one.
		if (limit > 0 && Names_Letters(name) == Names_Letters(g_sNameStyled[i]))
		{
			styled++;
		}
		else
		{
			strcopy(name, sizeof(name), g_sNamePlain[i]);
		}
		StrCat(line, maxlength, name);
		at = g_iNameTo[i];
		if (ColourSize(text[at]) == 0)
		{
			StrCat(line, maxlength, TITAN_TAG_TEXT_COLOR);
		}
	}
	StrCat(line, maxlength, text[at]);
	return styled;
}

/** Bytes of the text without its colour codes. */
int Names_Letters(const char[] text)
{
	int at, letters;
	while (text[at] != '\0')
	{
		int size = ColourSize(text[at]);
		if (size == 0)
		{
			letters++;
			size = 1;
		}
		at += size;
	}
	return letters;
}

/** Takes the colour codes out of the text. */
void Names_Strip(char[] text)
{
	int at, to;
	while (text[at] != '\0')
	{
		int size = ColourSize(text[at]);
		if (size > 0)
		{
			at += size;
			continue;
		}
		text[to++] = text[at++];
	}
	text[to] = '\0';
}
