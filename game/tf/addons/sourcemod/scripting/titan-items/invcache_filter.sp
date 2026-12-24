// titan-items: filtered backpack views cut from the cached page 1 of the whole
// backpack (invcache.sp InvCache_Get), when that page holds every item: type,
// rarity, search, chests and Unusual match as the API does
// (services/game/items/reads.ts itemMatch), so no read is needed.

/**
 * The filter of a type list with a search in it: "<type>\n<text>". The filter of
 * the chest list is the search itself, "" for all chests.
 */
void InvCache_JoinFilter(const char[] type, const char[] find, char[] filter, int maxlen)
{
	Format(filter, maxlen, "%s\n%s", type, find);
}

/** The type and the search ("" for none) of a type list's filter. */
void InvCache_SplitFilter(const char[] filter, char[] type, int typeLen, char[] find, int findLen)
{
	int end = FindCharInString(filter, '\n');
	if (end < 0)
	{
		strcopy(type, typeLen, filter);
		find[0] = '\0';
		return;
	}
	strcopy(type, end + 1 < typeLen ? end + 1 : typeLen, filter);
	strcopy(find, findLen, filter[end + 1]);
}

/** The search of the API: the type, or "<quality> <name>" without colour codes, case-insensitive. */
static bool InvCache_RowFound(JSONObject row, const char[] find)
{
	if (find[0] == '\0')
	{
		return true;
	}
	char text[ITEM_NAME_LEN + 40], quality[32], name[ITEM_NAME_LEN];
	row.GetString("type", text, sizeof(text));
	if (StrContains(text, find, false) != -1)
	{
		return true;
	}
	row.GetString("quality", quality, sizeof(quality));
	row.GetString("name", name, sizeof(name));
	Format(text, sizeof(text), "%s %s", quality, name);
	Titan_RemoveHexColors(text, sizeof(text));
	return StrContains(text, find, false) != -1;
}

/** Legacy filters, as GET /inventory applies them (type contains, rarity equals, search, chests). */
static bool InvCache_RowMatches(JSONObject row, BackpackView view, const char[] filter)
{
	char text[ITEM_NAME_LEN + 40];
	switch (view)
	{
		case View_Type:
		{
			char type[64], find[64];
			InvCache_SplitFilter(filter, type, sizeof(type), find, sizeof(find));
			row.GetString("type", text, sizeof(text));
			return StrContains(text, type) != -1 && InvCache_RowFound(row, find);
		}
		case View_Rarity:
		{
			row.GetString("quality", text, sizeof(text));
			return StrEqual(text, filter);
		}
		case View_Search:
		{
			return InvCache_RowFound(row, filter);
		}
		case View_Chests:
		{
			row.GetString("type", text, sizeof(text));
			if (!StrEqual(text, "Miscellaneous"))
			{
				return false;
			}
			row.GetString("function", text, sizeof(text));
			return StrContains(text, "chest", false) != -1 && StrContains(text, "fragment", false) == -1
				&& !StrEqual(text, "Item_StackOfChests") && InvCache_RowFound(row, filter);
		}
		case View_Unusual:
		{
			return row.HasKey("unusual");
		}
	}
	return true;
}

/**
 * A one-page list of the rows of `whole` that match the view (a new object). A
 * list of one type has its Unusual rows first (#1724), as `order=unusual` does.
 */
JSONObject InvCache_Cut(JSONObject whole, BackpackView view, const char[] filter)
{
	JSONArray all = view_as<JSONArray>(whole.Get("items"));
	JSONArray rows = new JSONArray();
	int count = all == null ? 0 : all.Length;
	int passes = view == View_Type ? 2 : 1;
	for (int pass = 0; pass < passes; pass++)
	{
		for (int i = 0; i < count; i++)
		{
			JSONObject row = view_as<JSONObject>(all.Get(i));
			bool now = passes == 1 || row.HasKey("unusual") == (pass == 0);
			if (now && InvCache_RowMatches(row, view, filter))
			{
				rows.Push(row);
			}
			delete row;
		}
	}
	delete all;
	JSONObject cut = new JSONObject();
	cut.SetInt("total", rows.Length);
	cut.Set("items", rows);
	delete rows;
	cut.SetInt("page", 1);
	cut.SetInt("pages", 1);
	return cut;
}
