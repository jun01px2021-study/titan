// titan-effects: the panel of the 8 equipped slots that the emotes, the sprays
// and the battle cries share (#1915). Only equipped slots have a row, and its
// key is the number of the slot, the same as in `em 3`. Key 9 is free for the
// menu itself, 0 is Exit.

/** Seconds a slot menu stays open: it holds the number keys of the player's weapons. */
#define SLOTMENU_TIME 20
#define SLOTMENU_KEY_MORE 9
/** Bytes of one row: eight of them fit in the 511 bytes of a panel. */
#define SLOTMENU_ROW 49

bool SlotMenu_Any(const char[][] items)
{
	for (int i = 0; i < EFFECT_SLOTS; i++)
	{
		if (items[i][0] != '\0')
		{
			return true;
		}
	}
	return false;
}

/** The title and the rows. The caller adds key 9 and TitanMenu_PageEnd, sends and deletes the panel. */
Panel SlotMenu_Panel(const char[] title, const char[][] items, const char[][] labels, bool alive)
{
	Panel panel = TitanMenu_Page(title);
	if (!alive)
	{
		panel.DrawText("You must be alive to use these.");
	}
	char row[SLOTMENU_ROW];
	for (int i = 0; i < EFFECT_SLOTS; i++)
	{
		if (items[i][0] == '\0')
		{
			continue;
		}
		TitanMenu_Fit(row, sizeof(row), labels[i]);
		panel.CurrentKey = i + 1;
		panel.DrawItem(row, alive ? ITEMDRAW_DEFAULT : ITEMDRAW_DISABLED);
	}
	return panel;
}
