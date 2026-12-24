// "Use my own TF2 weapon" (titantf/titan#1851): per class and weapon slot a
// player switches off every weapon Titan puts there. titan-robotweapons keeps
// the choice (own.sp) and has the menu; titan-tf2loadout leaves such a slot
// alone; !loadout (titan-items) opens the menu. All optional: ask
// TitanOwnWeapon_Has first, and call TitanOwnWeapon_MarkOptional in AskPluginLoad2.
#if defined _titan_own_weapon_included
 #endinput
#endif
#define _titan_own_weapon_included

/** The slots (1 = primary, 2 = secondary, 4 = melee) in which the player wants their own TF2 weapon, for the class they play. */
native int TitanRobotWeapons_OwnSlots(int client);

/** Open the "Weapons" menu of !loadout for the class the player plays. */
native void TitanRobotWeapons_OwnMenu(int client);

/**
 * The robot weapons the player took from the ground are put away in the next
 * frame ("Unequip All"): a saved one goes to their inventory, another one to
 * the ground. False when they have none.
 */
native bool TitanRobotWeapons_PutAway(int client);

stock void TitanOwnWeapon_MarkOptional()
{
	MarkNativeAsOptional("TitanRobotWeapons_OwnSlots");
	MarkNativeAsOptional("TitanRobotWeapons_OwnMenu");
	MarkNativeAsOptional("TitanRobotWeapons_PutAway");
}

/** titan-robotweapons is here with these natives. */
stock bool TitanOwnWeapon_Has()
{
	return GetFeatureStatus(FeatureType_Native, "TitanRobotWeapons_OwnSlots") == FeatureStatus_Available;
}

/** TitanRobotWeapons_OwnSlots, 0 without titan-robotweapons. */
stock int TitanOwnWeapon_Slots(int client)
{
	return TitanOwnWeapon_Has() ? TitanRobotWeapons_OwnSlots(client) : 0;
}
