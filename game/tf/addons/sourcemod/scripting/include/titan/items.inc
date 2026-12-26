// Natives, forward and stocks of titan-items (items domain,
// docs/game/ARCHITECTURE.md §10.1, §15.2).
//
// - TitanItems_AnnounceItem: the item-received chat line of the legacy
//   Item_Create (titan/item/function/item.sp), for plugins that show a grant
//   the server made (loot, contract rewards, unboxing). It never grants.
// - TitanItems_OfferChest: the "Open your chest now?" prompt after a chest was
//   earned (supply chest or drop, #141).
// - TitanItems_OpenOfferedChest: "Open it now" of the level-up panel, the same
//   as Yes on that prompt (#2029).
// - TitanItems_CanOfferChest: whether that prompt would be shown, i.e. whether
//   the player can open the chest on this server (#1670).
// - TitanItems_OnItemUse: the inventory's "Use" button for item types owned by
//   other plugins (consumables, miscellaneous items such as chests and gifts).
// - TitanItems_GetUsedItem: name and quality of the item whose "Use" was pressed.
// - TitanItems_RarityColor: legacy GetRarityColor (titan/item/function/rarity.sp).
// - TitanItems_TypeName: the name players see for a stored item type (#846).
//
// Optional dependency: include with REQUIRE_PLUGIN undefined and guard native
// calls with LibraryExists(TITAN_ITEMS_LIBRARY).
#if defined _titan_items_included
 #endinput
#endif
#define _titan_items_included

#define TITAN_ITEMS_LIBRARY "titan-items"

/**
 * Print "<name> has <method>: <item>" in the item's rarity color (and a hint
 * to the receiver) to players with item notifications on.
 *
 * @param client      Receiver.
 * @param method      Verb, e.g. "found", "unboxed", "received".
 * @param quality     Rarity name (color).
 * @param name        Item name (legacy #RRGGBB codes are stripped).
 * @param quantity    Copies (> 1 adds "(xN)").
 * @param announceAll Everyone (true) or only the receiver.
 */
native void TitanItems_AnnounceItem(int client, const char[] method, const char[] quality, const char[] name, int quantity = 1, bool announceAll = true);

/**
 * Ask "Open your <name> now?" (#141). Yes opens that chest or fragment at once
 * and shows what was inside (#2028); No closes. An offer still on screen is not
 * replaced by the next one, so a run of pickups asks once. Nothing is asked
 * where TitanItems_CanOfferChest is false.
 *
 * @param client  Receiver (a human).
 * @param name    Item name as granted, e.g. "Rare Chest", "Supply Chest Fragment".
 * @param levelUp The chest of a level-up: opening it from here is logged.
 */
native void TitanItems_OfferChest(int client, const char[] name, bool levelUp = false);

/**
 * Whether the player can open this chest on this server, by the check the
 * opening itself uses (titan/chests.inc, #1670). Where false,
 * TitanItems_OfferChest asks nothing: say where the chest is instead.
 *
 * @param client Receiver (a human).
 * @param name   Item name as granted, e.g. "Rare Chest", "Supply Chest Fragment".
 * @return       true when the prompt may be shown.
 */
native bool TitanItems_CanOfferChest(int client, const char[] name);

/**
 * Open a chest or supply fragment the player just got at once, the same as Yes
 * on the prompt of TitanItems_OfferChest: the 18+ question still comes first
 * where it is due.
 *
 * @param client Receiver (a human).
 * @param name   Item name as granted, e.g. "Rare Chest".
 * @param levelUp The chest is from a level-up (one log line when it opened).
 * @return       false when the player can't open it on this server.
 */
native bool TitanItems_OpenOfferedChest(int client, const char[] name, bool levelUp = true);

/**
 * The player pressed "Use" on an inventory item that titan-items does not use
 * itself (types "Consumable" and "Miscellaneous").
 *
 * @return Plugin_Handled when a plugin handled it; otherwise the player is told
 *         the item cannot be used from here.
 */
forward Action TitanItems_OnItemUse(int client, const char[] inventoryId, const char[] itemRef, const char[] type, const char[] itemFunction);

/**
 * Name and quality of the item open in the player's inspect panel: inside
 * TitanItems_OnItemUse, the item whose "Use" was pressed (#1316).
 *
 * @return false when no item is open.
 */
native bool TitanItems_GetUsedItem(int client, char[] name, int nameLen, char[] quality, int qualityLen);

/** Hex color (no '#') of a rarity; grey for unknown ones. */
stock void TitanItems_RarityColor(const char[] rarity, char[] out, int maxlen)
{
	static const char names[][] = { "Common", "Uncommon", "Rare", "Epic", "Legendary", "Mythic", "Holy", "Divine", "Grand", "Sacred", "Exotic", "Corrupted", "Lost", "Iconic", "Titanium" };
	static const char colors[][] = { "7E7E7E", "00AA4C", "008EC1", "ac00e6", "DB9E1C", "FFD700", "1AA691", "6C70E8", "E66E32", "c887ec", "921B54", "7A1515", "0BB2D4", "FF4F9A", "EB4B4B" };
	for (int i = 0; i < sizeof(names); i++)
	{
		if (StrEqual(rarity, names[i]))
		{
			strcopy(out, maxlen, colors[i]);
			return;
		}
	}
	strcopy(out, maxlen, "7E7E7E");
}

/**
 * The name players see for a stored item type. Seven types were renamed
 * (#846) while items keep the stored name (@hype/contracts/item-type-names);
 * any other type is copied as it is.
 */
stock void TitanItems_TypeName(const char[] type, char[] out, int maxlen)
{
	static const char stored[][] = { "Battle Call", "Medic Cry", "Dispenser Theme", "Chat Dye", "Name Dye", "Ubercharge Reaction", "Taunt Reaction", "Player Title" };
	static const char shown[][] = { "Battle Cry", "Medic Call", "Dispenser Music", "Chat Paint", "Name Paint", "Ubercharge Music", "Taunt Music", "Title" };
	for (int i = 0; i < sizeof(stored); i++)
	{
		if (StrEqual(type, stored[i]))
		{
			strcopy(out, maxlen, shown[i]);
			return;
		}
	}
	strcopy(out, maxlen, type);
}

public SharedPlugin __pl_titan_items =
{
	name = TITAN_ITEMS_LIBRARY,
	file = "titan-items.smx",
#if defined REQUIRE_PLUGIN
	required = 1,
#else
	required = 0,
#endif
};

#if !defined REQUIRE_PLUGIN
public void __pl_titan_items_SetNTVOptional()
{
	MarkNativeAsOptional("TitanItems_AnnounceItem");
	MarkNativeAsOptional("TitanItems_OfferChest");
	MarkNativeAsOptional("TitanItems_CanOfferChest");
	MarkNativeAsOptional("TitanItems_OpenOfferedChest");
	MarkNativeAsOptional("TitanItems_GetUsedItem");
}
#endif
