// titan-chat: the name tags on the scoreboard (#231): "<tag> name <tag>", in the
// scoreboard's own colour. TF2 draws the scoreboard and the kill feed itself,
// with the name in its copy of the server's `userinfo` table (engine
// player_info_t: char name[32], int userID, ...). Only that name is written
// here. The player's name on the server (%N, GetClientName, bans, logs, the
// website) stays the Steam name.
//
// The tags are shown whole or not at all in the 31 bytes the table has
// (NameTags_BoardName). The engine writes its own name back when a player joins
// or changes a client setting, so a timer looks again every NAME_BOARD_INTERVAL
// s and writes only what differs. An entry that does not hold the player's
// userid where it should is left alone.
// `titan_name_tags_scoreboard 0` puts the Steam names back.

#define NAME_BOARD_INTERVAL 2.0
#define NAME_BOARD_ENTRY_MAX 512 // player_info_t is about 140 bytes

static ConVar s_cvBoard;
static int s_iBoardOf[MAXPLAYERS + 1]; // userid whose entry holds tags (0 = none)

/** From OnPluginStart (Cache_BeginBatch). */
void NameBoard_Init()
{
	s_cvBoard = CreateConVar("titan_name_tags_scoreboard", "1",
		"Show name tags around names on the scoreboard and in the kill feed (0 = Steam names only)", _, true, 0.0, true, 1.0);
	CreateTimer(NAME_BOARD_INTERVAL, Timer_NameBoard, _, TIMER_REPEAT);
}

public Action Timer_NameBoard(Handle timer)
{
	for (int client = 1; client <= MaxClients; client++)
	{
		if (Chat_IsHuman(client))
		{
			NameBoard_Update(client, s_cvBoard.BoolValue);
		}
	}
	return Plugin_Continue;
}

/** An unload or reload: the Steam names back. */
public void OnPluginEnd()
{
	for (int client = 1; client <= MaxClients; client++)
	{
		if (Chat_IsHuman(client))
		{
			NameBoard_Update(client, false);
		}
	}
}

/** The player's scoreboard name: with the tags of the cache, or without `tags` the plain name when tags were written. */
static void NameBoard_Update(int client, bool tags)
{
	int userid = GetClientUserId(client);
	char name[MAX_NAME_LENGTH], shown[NAME_BOARD_ROOM + 1];
	GetClientName(client, name, sizeof(name));
	strcopy(shown, sizeof(shown), name);
	bool tagged = tags && g_Cache[client].loaded
		&& NameTags_BoardName(name, g_Cache[client].frontTagPlain, g_Cache[client].backTagPlain, shown, sizeof(shown));
	if (!tagged && s_iBoardOf[client] != userid)
	{
		return; // no tags, and none written: the entry is the engine's own
	}
	int table = FindStringTable("userinfo");
	int row = client - 1;
	if (table == INVALID_STRING_TABLE || row >= GetStringTableNumStrings(table))
	{
		return;
	}
	char entry[NAME_BOARD_ENTRY_MAX];
	int size = GetStringTableDataLength(table, row);
	if (size < NAME_BOARD_ROOM + 5 || size > sizeof(entry) || GetStringTableData(table, row, entry, sizeof(entry)) != size
		|| NameTags_EntryUserId(entry) != userid)
	{
		return;
	}
	if (!StrEqual(entry, shown))
	{
		for (int i = 0; i <= NAME_BOARD_ROOM; i++)
		{
			entry[i] = '\0';
		}
		strcopy(entry, NAME_BOARD_ROOM + 1, shown);
		SetStringTableData(table, row, entry, size);
	}
	s_iBoardOf[client] = tagged ? userid : 0;
}
