// titan-challenges: a list of one pack is no choice (#2029). When "All packs" has one
// category, or a category one pack, the menu goes straight on to what is inside,
// and Back goes past it the same way.

/** True when `menu`, the list of `view`, had one real row: the next or the last list is open, and the caller deletes `menu`. */
bool Packs_Skip(int client, Menu menu, int view, bool back)
{
	char only[32];
	if (menu.ItemCount != 1 || !menu.GetItem(0, only, sizeof(only)) || only[0] == '\0')
	{
		return false;
	}
	g_iViewFirst[client][view] = 0;
	if (view == CHALLENGES_VIEW_CATEGORIES)
	{
		if (back)
		{
			Menus_Main(client);
			return true;
		}
		g_iViewFirst[client][CHALLENGES_VIEW_SETS] = 0;
		strcopy(g_sViewCategory[client], sizeof(g_sViewCategory[]), only);
		Menus_Sets(client);
		return true;
	}
	if (back)
	{
		Menus_Categories(client, true);
		return true;
	}
	g_iViewFirst[client][CHALLENGES_VIEW_SET] = 0;
	strcopy(g_sViewSet[client], sizeof(g_sViewSet[]), only);
	Menus_SetChallenges(client);
	return true;
}

/** The row of a list with nothing in it. */
void Packs_NoneRow(Menu menu)
{
	if (menu.ItemCount == 0)
	{
		menu.AddItem("", "No campaign contracts yet.", ITEMDRAW_DISABLED);
	}
}
