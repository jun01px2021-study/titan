// Passive items (#308): they work while the player owns them, without a loadout
// slot. The server lists the copies a player can use in the snapshot section
// `inventory` (packages/game-contract/src/domains/items.ts):
//   inventory.passives.<item id>   copies owned, absent when none
// It leaves out copies that are listed, held by a game or wrapped as a present,
// and sends the section again whenever the inventory changes. A plugin reads it
// where it reads its other player values, in TitanAPI_OnPlayerLoaded and
// TitanAPI_OnPlayerSectionUpdated, so the effect starts and stops without a
// new connection. Two copies do no more than one.
//
// A new passive item: add its id here, ask TitanPassive_Owned in the plugin
// that has the effect.
#if defined _titan_passives_included
 #endinput
#endif
#define _titan_passives_included

/** Spoiler: `/spoiler` in a chat line hides the rest of it (titan-chat). */
#define TITAN_PASSIVE_SPOILER "142"

/** Room for the snapshot path of one passive item. */
#define TITAN_PASSIVE_PATH 64

/** The snapshot path of a passive item. */
stock void TitanPassive_Path(const char[] itemId, char[] path, int maxlen)
{
	Format(path, maxlen, "inventory.passives.%s", itemId);
}

/** Whether the player owns a copy of the passive item that works now. */
stock bool TitanPassive_Owned(int client, const char[] itemId)
{
	char path[TITAN_PASSIVE_PATH];
	TitanPassive_Path(itemId, path, sizeof(path));
	int copies;
	return TitanAPI_GetInt(client, path, copies) && copies > 0;
}
