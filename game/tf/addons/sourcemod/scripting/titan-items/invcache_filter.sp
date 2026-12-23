// titan-items: filtered backpack views cut from the cached page 1 of the whole
// backpack (invcache.sp InvCache_Get), when that page holds every item: type,
// rarity, search, chests and Unusual match as the API does
// (services/game/items/reads.ts itemMatch), so no read is needed.

/** Legacy filters, as GET /inventory applies them (type contains, rarity equals, search, chests). */
static bool InvCache_RowMatches(JSONObject row, BackpackView view, const char[] filter)
{
	char text[ITEM_NAME_LEN + 40];
	switch (view)
	{
		case View_Type:
		{
			row.GetString("type", text, sizeof(text));
			return StrContains(text, filter) != -1;
		}
		case View_Rarity:
		{
			row.GetString("quality", text, sizeof(text));
			return StrEqual(text, filter);
		}
		case View_Search:
		{
			// The type, or "<quality> <name>" without colour codes, case-insensitive.
			row.GetString("type", text, sizeof(text));
			if (StrContains(text, filter, false) != -1)
			{
				return true;
			}
			char quality[32];
			char name[ITEM_NAME_LEN];
			row.GetString("quality", quality, sizeof(quality));
			row.GetString("name", name, sizeof(name));
			Format(text, sizeof(text), "%s %s", quality, name);
			Titan_RemoveHexColors(text, sizeof(text));
			return StrContains(text, filter, false) != -1;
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
				&& !StrEqual(text, "Item_StackOfChests");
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
