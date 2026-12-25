// titan-consumables: the chance that a consumable fails (titantf/titan#310).
// Staff set it per item on the website, in percent (`inventory.failChances` has
// the items above 0 that the player owns). The server rolls once per
// `store.consume` and keeps the outcome with it (`fizzled` in the result).
// This file only shows the chance before the use and announces a failed one.
//
// An item with a chance waits for the server's answer (Slots_Emit), so its
// effect never starts before the outcome is known. The chance sent with the
// use is the one the player was shown: the server never rolls with a higher one.

StringMap g_FailShown[MAXPLAYERS + 1]; // itemRef → the chance this player was told

void FailChance_ResetClient(int client)
{
	delete g_FailShown[client];
}

/** The chance in percent that this item fails; 0 for nearly every item. */
int FailChance_Of(int client, const char[] itemRef)
{
	if (!g_bApi || itemRef[0] == '\0')
	{
		return 0;
	}
	char path[96];
	Format(path, sizeof(path), "inventory.failChances.%s", itemRef);
	int chance = 0;
	TitanAPI_GetInt(client, path, chance);
	return chance;
}

/** The chance to send with a use: the one shown, or less when staff lowered it since. */
int FailChance_Agreed(int client, const char[] itemRef)
{
	int shown = 0;
	if (g_FailShown[client] != null)
	{
		g_FailShown[client].GetValue(itemRef, shown);
	}
	int chance = FailChance_Of(client, itemRef);
	return chance < shown ? chance : shown;
}

/**
 * True = the player knows the chance of the item in `slot`, or it has none.
 * The first use of such an item since they joined, or since its chance rose,
 * only tells them, with the slots open again: the next press uses it.
 */
bool FailChance_Shown(int client, int slot)
{
	int index = slot - 1;
	int chance = FailChance_Of(client, g_sSlotRef[client][index]);
	if (chance <= FailChance_Agreed(client, g_sSlotRef[client][index]))
	{
		return true;
	}
	if (g_FailShown[client] == null)
	{
		g_FailShown[client] = new StringMap();
	}
	g_FailShown[client].SetValue(g_sSlotRef[client][index], chance);
	char name[96];
	strcopy(name, sizeof(name), g_sSlotName[client][index]);
	Titan_RemoveHexColors(name, sizeof(name));
	Titan_PrintToChat(client, "%s has a %d%% chance to fail. A failed use does nothing and still uses up the item. Use it again to go on.", name, chance);
	Cons_Log(client, g_sSlotFunction[client][index], "ask fail_chance");
	if (slot <= CONS_SLOTS) // not the item used straight from the inventory
	{
		SlotsMenu_Show(client);
	}
	return false;
}

/** True = this use failed on the server's roll: everyone is told, no effect runs, the unit stays spent. */
bool FailChance_Fizzled(int client, JSONObject result, const ConsumePending pending)
{
	if (!result.HasKey("fizzled") || !result.GetBool("fizzled"))
	{
		return false;
	}
	char name[96], quality[24];
	strcopy(name, sizeof(name), pending.name);
	strcopy(quality, sizeof(quality), pending.quality);
	Dud_PublicItem(pending.func, name, sizeof(name), quality, sizeof(quality));
	Cons_PrintItemMessage(client, "failed to use", quality, name, StrEqual(pending.func, "Item_Reanimate") ? GetClientTeam(client) : 0);
	Titan_PrintPlain(client, "\x07FF4040Bad luck, your item failed. It is used up.");
	Cons_Log(client, pending.func, "use failed=1");
	Slots_Load(client);
	return true;
}

/**
 * The server's answer is in and the effect is next. An item that waited only
 * because of its chance passes its rules again: a cooldown may have started in
 * between. False = refund.
 */
bool FailChance_StillUsable(int client, const char[] fn)
{
	return Results_WaitsForResult(fn) || Slots_CheckUsable(client, fn);
}
