// titan-items: what the loadout menu lists (#1914): the slots a search finds,
// the closest names when it finds none, and the rows of a group. The rules of a
// match are in loadout-find-pure.sp, the screens in loadout_views.sp.

#define LOADOUT_ROWS_PER_PAGE 6
/** Visible characters of a row: six of them with the keys fit the menu limit of TF2. */
#define LOADOUT_ROW_WIDTH 52
/** Names offered when a search finds nothing. */
#define LOADOUT_CLOSEST_ROWS 5
/** Marks a row that stands for all numbered slots of a kind: "*emote". */
#define LOADOUT_FAMILY_MARK '*'
/** Marks a row that opens a menu of another plugin: "cmd:sm_pets". */
#define LOADOUT_LINK_MARK "cmd:"
/** The last row of "All slots": the first screen has no key left for it when Back goes to the store hub. */
#define LOADOUT_UNEQUIP_ROW "#unequip"

/** What players look for in the loadout and find in another menu: command, label, words. */
stock const char g_LoadoutLinks[][][] =
{
	{ "sm_tf2loadout", "TF2 Loadout (hats, weapons)", "tf2|hat|cosmetics|misc|weapon|gun" },
	{ "sm_pets", "Pets", "pet|companion" },
	{ "sm_skin", "Player model", "skin|character" }
};

/** The slots of the last search: they stay on the list when their item changes. */
static ArrayList s_Found[MAXPLAYERS + 1];

void Loadout_SetView(int client, LoadoutView view)
{
	g_Menu[client].loadoutView = view;
	g_Menu[client].loadoutPage = 0;
}

/** Room for a slot row on this server: "Weapons" needs the plugin that swaps them. */
static bool Loadout_RowHere(const char[] key)
{
	return !StrEqual(key, SLOTS_WEAPONS) || TitanOwnWeapon_Has();
}

/* ---- Search ---- */

/** Open what fits `typed`, once the loadout is loaded: before that every slot would look empty. */
void Loadout_Find(int client, const char[] typed)
{
	strcopy(g_Menu[client].loadoutFind, sizeof(g_Menu[].loadoutFind), typed);
	Titan_LoadingUntil(client, Loadout_IsReady, Loadout_FindLoaded, 0, "Loading your loadout");
}

static bool Loadout_IsReady(int client)
{
	return g_bApi && TitanAPI_IsPlayerLoaded(client);
}

/** One slot at once, several as a list, none with the closest names. */
static void Loadout_FindLoaded(int client, any data)
{
	char typed[TITAN_SEARCH_LEN], plain[TITAN_SEARCH_LEN];
	strcopy(typed, sizeof(typed), g_Menu[client].loadoutFind);
	TitanSearch_Plain(typed, plain, sizeof(plain));
	if (plain[0] == '\0')
	{
		Loadout_SetView(client, LoadoutView_Home);
		Loadout_Menu(client);
		return;
	}
	if (s_Found[client] == null)
	{
		s_Found[client] = new ArrayList(ByteCountToCells(SLOT_KEY_LEN));
	}
	ArrayList found = s_Found[client];
	Loadout_Collect(client, typed, found);
	char singular[TITAN_SEARCH_LEN];
	strcopy(singular, sizeof(singular), typed);
	if (found.Length == 0 && TitanSearch_Singular(singular))
	{
		Loadout_Collect(client, singular, found);
	}
	if (found.Length == 0)
	{
		LogMessage("loadout search: no slot for \"%s\"", plain);
		PrintToChat(client, "%s No loadout slot is called \"%s\". These names come closest.", CHAT_TAG, typed);
		Loadout_CollectClosest(typed, found);
		Loadout_SetView(client, LoadoutView_Closest);
		Loadout_Menu(client);
		return;
	}
	Loadout_SetView(client, LoadoutView_Found);
	if (found.Length == 1)
	{
		char key[SLOT_KEY_LEN];
		found.GetString(0, key, sizeof(key));
		Loadout_OpenRow(client, key);
		return;
	}
	Loadout_FoldFamilies(found);
	Loadout_Menu(client);
}

/**
 * The slots and menus a search finds, the best first: names it starts a word
 * of, then slots whose item has that name. Only when no name starts with it
 * the middle of a word counts too ("hat" is not the "Chat" Paint).
 */
static void Loadout_Collect(int client, const char[] typed, ArrayList found)
{
	found.Clear();
	ArrayList inside = new ArrayList(ByteCountToCells(SLOT_KEY_LEN));
	ArrayList worn = new ArrayList(ByteCountToCells(SLOT_KEY_LEN));
	char key[SLOT_KEY_LEN], label[64], filter[ITEM_TYPE_LEN], text[LOADOUT_TEXT_LEN], name[ITEM_NAME_LEN];
	for (int row = 0; row < Slots_MenuCount(); row++)
	{
		if (!Slots_MenuRow(row, key, sizeof(key), label, sizeof(label), filter, sizeof(filter)) || !Loadout_RowHere(key))
		{
			continue;
		}
		LoadoutFind_Text(key, label, text, sizeof(text));
		int fit = TitanSearch_Fit(text, typed);
		if (fit == TitanFit_Word)
		{
			found.PushString(key);
			continue;
		}
		int i = Slots_IndexOf(key);
		if (i >= 0 && g_bSlotFilled[client][i])
		{
			strcopy(name, sizeof(name), g_sSlotName[client][i]);
			Titan_RemoveHexColors(name, sizeof(name));
			int wornFit = TitanSearch_Fit(name, typed);
			if (wornFit == TitanFit_Word)
			{
				worn.PushString(key);
				continue;
			}
			fit = wornFit > fit ? wornFit : fit;
		}
		if (fit == TitanFit_Inside)
		{
			inside.PushString(key);
		}
	}
	bool elsewhere = false; // meant for a menu this server does not have
	for (int i = 0; i < sizeof(g_LoadoutLinks); i++)
	{
		FormatEx(text, sizeof(text), "%s|%s", g_LoadoutLinks[i][1], g_LoadoutLinks[i][2]);
		if (TitanSearch_Fit(text, typed) != TitanFit_Word)
		{
			continue;
		}
		if (!CommandExists(g_LoadoutLinks[i][0]))
		{
			elsewhere = true;
		}
		else
		{
			FormatEx(key, sizeof(key), "%s%s", LOADOUT_LINK_MARK, g_LoadoutLinks[i][0]);
			found.PushString(key);
		}
	}
	Loadout_Append(found, worn);
	if (found.Length == 0 && !elsewhere)
	{
		Loadout_Append(found, inside);
	}
	delete inside;
	delete worn;
}

static void Loadout_Append(ArrayList list, ArrayList more)
{
	char key[SLOT_KEY_LEN];
	for (int i = 0; i < more.Length; i++)
	{
		more.GetString(i, key, sizeof(key));
		list.PushString(key);
	}
}

/** The names nearest to a search that found nothing, numbered slots as one. */
static void Loadout_CollectClosest(const char[] typed, ArrayList found)
{
	found.Clear();
	int distances[LOADOUT_CLOSEST_ROWS];
	char key[SLOT_KEY_LEN], label[64], filter[ITEM_TYPE_LEN], text[LOADOUT_TEXT_LEN];
	for (int row = 0; row < Slots_MenuCount(); row++)
	{
		if (!Slots_MenuRow(row, key, sizeof(key), label, sizeof(label), filter, sizeof(filter)) || !Loadout_RowHere(key))
		{
			continue;
		}
		if (Loadout_IsNumbered(key))
		{
			LoadoutFind_Family(label, label, sizeof(label));
			LoadoutFind_Family(key, key, sizeof(key));
			Format(key, sizeof(key), "%c%s", LOADOUT_FAMILY_MARK, key);
			if (found.FindString(key) >= 0)
			{
				continue;
			}
		}
		LoadoutFind_Text(key[key[0] == LOADOUT_FAMILY_MARK ? 1 : 0], label, text, sizeof(text));
		int distance = TitanSearch_Closeness(text, typed);
		int at = found.Length;
		while (at > 0 && distances[at - 1] > distance)
		{
			at--;
		}
		if (at >= LOADOUT_CLOSEST_ROWS)
		{
			continue;
		}
		if (found.Length == LOADOUT_CLOSEST_ROWS)
		{
			found.Erase(LOADOUT_CLOSEST_ROWS - 1);
		}
		for (int i = found.Length; i > at; i--)
		{
			distances[i] = distances[i - 1];
		}
		distances[at] = distance;
		if (at == found.Length)
		{
			found.PushString(key);
		}
		else
		{
			found.ShiftUp(at);
			found.SetString(at, key);
		}
	}
}

/** A list longer than a page shows the numbered slots of a kind as one row, unless that is all it has. */
static void Loadout_FoldFamilies(ArrayList found)
{
	if (found.Length <= LOADOUT_ROWS_PER_PAGE)
	{
		return;
	}
	ArrayList folded = new ArrayList(ByteCountToCells(SLOT_KEY_LEN));
	char key[SLOT_KEY_LEN];
	for (int i = 0; i < found.Length; i++)
	{
		found.GetString(i, key, sizeof(key));
		Loadout_PushFolded(folded, key);
	}
	if (folded.Length > 1)
	{
		found.Clear();
		Loadout_Append(found, folded);
	}
	delete folded;
}

/* ---- Rows ---- */

/** The slot is one of several of its kind: "emote3". */
bool Loadout_IsNumbered(const char[] key)
{
	int len = strlen(key);
	return len > 0 && IsCharNumeric(key[len - 1]) && StrContains(key, LOADOUT_LINK_MARK) != 0;
}

/** Add a slot; a numbered one as the row of its kind, once. */
static void Loadout_PushFolded(ArrayList rows, const char[] key)
{
	char row[SLOT_KEY_LEN];
	strcopy(row, sizeof(row), key);
	if (Loadout_IsNumbered(key))
	{
		LoadoutFind_Family(key, row, sizeof(row));
		Format(row, sizeof(row), "%c%s", LOADOUT_FAMILY_MARK, row);
		if (rows.FindString(row) >= 0)
		{
			return;
		}
	}
	rows.PushString(row);
}

/** The rows of the screen the player is on (a new list, the caller deletes it). */
ArrayList Loadout_Rows(int client)
{
	ArrayList rows = new ArrayList(ByteCountToCells(SLOT_KEY_LEN));
	LoadoutView view = g_Menu[client].loadoutView;
	if (view == LoadoutView_Found || view == LoadoutView_Closest)
	{
		if (s_Found[client] != null)
		{
			Loadout_Append(rows, s_Found[client]);
		}
		return rows;
	}
	char key[SLOT_KEY_LEN], family[SLOT_KEY_LEN], label[64], filter[ITEM_TYPE_LEN];
	for (int row = 0; row < Slots_MenuCount(); row++)
	{
		if (!Slots_MenuRow(row, key, sizeof(key), label, sizeof(label), filter, sizeof(filter)) || !Loadout_RowHere(key))
		{
			continue;
		}
		if (view == LoadoutView_All)
		{
			rows.PushString(key);
		}
		else if (view == LoadoutView_Family)
		{
			LoadoutFind_Family(key, family, sizeof(family));
			if (Loadout_IsNumbered(key) && StrEqual(family, g_Menu[client].loadoutFamily))
			{
				rows.PushString(key);
			}
		}
		else if (LoadoutFind_Group(key) == g_Menu[client].loadoutGroup)
		{
			Loadout_PushFolded(rows, key);
		}
	}
	if (view == LoadoutView_All && rows.Length > 0)
	{
		rows.PushString(LOADOUT_UNEQUIP_ROW);
	}
	return rows;
}
