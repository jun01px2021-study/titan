// titan-hop: who plays on the server of the "Join this server?" screen (confirm.sp, #1978):
// `GET /servers/hop/:id/players`, the names, levels and Away marks of the website's own server list.
// Asked when the screen opens and drawn when the answer is there; without one the screen stays as it is.

/** The same server's names are used again for this long (Back, then the same server). */
#define ROSTER_KEEP_SECONDS 10
/** Most people of one server (TF2 has 100 slots at most), plus the line under them. */
#define ROSTER_MAX_LINES 101

static ArrayList s_Lines[MAXPLAYERS + 1];             // the lines, ROSTER_LINE_LEN each; null = not known
static char s_sRosterId[MAXPLAYERS + 1][32];          // the server they are of
static int s_iRosterAt[MAXPLAYERS + 1];
static int s_iRosterPlayers[MAXPLAYERS + 1];
static int s_iRosterBots[MAXPLAYERS + 1];
/** The first names of this map are in the server log. */
static bool s_bRosterLogged;

void Roster_OnMapStart()
{
	s_bRosterLogged = false;
}

void Roster_ResetClient(int client)
{
	delete s_Lines[client];
	s_sRosterId[client][0] = '\0';
}

/** The screen of `server` opens: keep names that are still fresh, else ask for them. */
void Roster_Open(int client, const HopServer server)
{
	if (s_Lines[client] != null && StrEqual(s_sRosterId[client], server.id)
		&& GetTime() - s_iRosterAt[client] < ROSTER_KEEP_SECONDS)
	{
		return;
	}
	Roster_ResetClient(client);
	if (!g_bApi || !server.online)
	{
		return;
	}
	char path[64];
	FormatEx(path, sizeof(path), "/servers/hop/%s/players", server.id);
	TitanAPI_Get(path, null, Roster_OnAnswer, GetClientUserId(client));
}

public void Roster_OnAnswer(int httpStatus, JSON body, const char[] error, any userId)
{
	if (httpStatus != 200 || body == null)
	{
		LogMessage("Join screen: the player names did not load (HTTP %d %s)", httpStatus, error);
		return;
	}
	int client = GetClientOfUserId(userId);
	if (!Hop_IsHuman(client))
	{
		return;
	}
	JSONObject root = view_as<JSONObject>(body);
	char id[32];
	if (!root.HasKey("people") || !root.GetString("id", id, sizeof(id)) || !Confirm_IsShowing(client, id))
	{
		return; // closed, another menu is open, or another server by now
	}
	Roster_Read(client, root, id);
	Confirm_Draw(client, 0);
}

static void Roster_Read(int client, JSONObject root, const char[] id)
{
	Roster_ResetClient(client);
	strcopy(s_sRosterId[client], sizeof(s_sRosterId[]), id);
	s_iRosterAt[client] = GetTime();
	s_iRosterPlayers[client] = Cache_ReadInt(root, "players");
	s_iRosterBots[client] = Cache_ReadInt(root, "bots");
	s_Lines[client] = new ArrayList(ByteCountToCells(ROSTER_LINE_LEN));
	JSONArray people = view_as<JSONArray>(root.Get("people"));
	int named = people.Length;
	char name[96], line[ROSTER_LINE_LEN];
	for (int i = 0; i < named && i < ROSTER_MAX_LINES - 1; i++)
	{
		JSONObject row = view_as<JSONObject>(people.Get(i));
		if (!row.GetString("name", name, sizeof(name)))
		{
			name[0] = '\0';
		}
		TitanAPI_SanitizeRemoteText(name, sizeof(name));
		Roster_LineText(name, sizeof(name), Cache_ReadInt(row, "level"), Cache_ReadBool(row, "away"), line, sizeof(line));
		s_Lines[client].PushString(line);
		delete row;
	}
	delete people;
	Roster_RestText(s_iRosterPlayers[client], named, line, sizeof(line));
	if (line[0] != '\0')
	{
		s_Lines[client].PushString(line);
	}
	if (!s_bRosterLogged)
	{
		s_bRosterLogged = true;
		LogMessage("Join screen: names shown for %d of %d players on the picked server", named, s_iRosterPlayers[client]);
	}
}

/** The player counts that came with the names, which are newer than the list's. False without names. */
bool Roster_Counts(int client, int &players, int &bots)
{
	if (s_Lines[client] == null)
	{
		return false;
	}
	players = s_iRosterPlayers[client];
	bots = s_iRosterBots[client];
	return true;
}

/**
 * The names of page `page` as one text, a line each ("" when there are none), and how many pages there
 * are, for a first page and later pages with that many bytes left.
 */
void Roster_PageText(int client, int page, int firstBytes, int nextBytes, char[] out, int maxlen, int &pages)
{
	out[0] = '\0';
	pages = 1;
	if (s_Lines[client] == null)
	{
		return;
	}
	int count = s_Lines[client].Length;
	int bytes[ROSTER_MAX_LINES];
	char line[ROSTER_LINE_LEN];
	for (int i = 0; i < count; i++)
	{
		s_Lines[client].GetString(i, line, sizeof(line));
		bytes[i] = strlen(line);
	}
	pages = Roster_Pages(bytes, count, firstBytes, nextBytes);
	int start, end;
	if (!Roster_Page(bytes, count, page, firstBytes, nextBytes, start, end))
	{
		return;
	}
	for (int i = start; i < end; i++)
	{
		s_Lines[client].GetString(i, line, sizeof(line));
		if (i > start)
		{
			StrCat(out, maxlen, "\n");
		}
		StrCat(out, maxlen, line);
	}
}
