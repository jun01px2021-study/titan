// The copies of titan-cosmetics' Golden and Ice skins (skin_copy.sp), for every plugin that goes
// through what a player wears (titantf/titan#1594). A copy lies over a hat or the held weapon and
// is never gear: it is not upgraded, refunded, counted or given stats.
#if defined _titan_skin_copy_included
 #endinput
#endif
#define _titan_skin_copy_included

#include <sdktools>

/** Golden Wrench: the item a gold copy is made as. The real one is a weapon, never a wearable. */
#define TITAN_SKIN_COPY_ITEM 169

/** The item level of every wearable titan-cosmetics makes for a skin, and of Rafmod's own helpers. */
#define TITAN_SKIN_HELPER_LEVEL 414918

/**
 * `wearable` (any tf_wearable* entity) is made for a skin, not something the player equipped: a copy in
 * gold metal, or a copy or body with a model of ours, which is known by its item level.
 */
stock bool TitanSkinCopy_Is(int wearable)
{
	if (GetEntProp(wearable, Prop_Send, "m_iItemDefinitionIndex") == TITAN_SKIN_COPY_ITEM)
	{
		return true;
	}
	char netClass[64];
	int offset = GetEntityNetClass(wearable, netClass, sizeof(netClass)) ? FindSendPropInfo(netClass, "m_iEntityLevel") : -1;
	// All 4 bytes: GetEntProp would read the 8 bits that clients get.
	return offset > 0 && GetEntData(wearable, offset, 4) == TITAN_SKIN_HELPER_LEVEL;
}
