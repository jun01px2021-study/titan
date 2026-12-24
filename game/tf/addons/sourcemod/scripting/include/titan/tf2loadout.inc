// TF2 loadouts from titan.tf (titantf/titan#1726): titan-tf2loadout puts the
// weapons and hats of a player's loadout on them. The taunt and the killstreak
// looks are titan-cosmetics' work, so it asks here.
#if defined _titan_tf2loadout_included
 #endinput
#endif
#define _titan_tf2loadout_included

/** The weapon came from the player's TF2 loadout with a killstreak of its own: `!sheen` leaves it alone. */
native bool TitanTf2Loadout_HasKillstreak(int client, int weapon);

/**
 * The taunt of the player's TF2 loadout for the class they play. False when
 * there is none, or when loadouts are off here.
 *
 * @param defindex  The taunt's item number.
 * @param effect    Particle system of its unusual effect in the player's team colour, "" for none.
 */
native bool TitanTf2Loadout_GetTaunt(int client, int &defindex, char[] effect, int maxlen);

/**
 * The weapon slots (1 = primary, 2 = secondary, 4 = melee) the player's TF2
 * loadout has a weapon for, for the class they play; 0 when it gives none here.
 * A slot in which they want their own weapon (titan/own-weapon) counts too.
 */
native int TitanTf2Loadout_WeaponSlots(int client);

/** The random loadout event runs (#212): everybody of a class has the same random weapons, so give none of your own. */
native bool TitanTf2Loadout_IsRandom();

/**
 * The player killed somebody with the weapon of this item number. True when it is a Strange one of their TF2 loadout
 * (#1886): its counter went up by one in the game. Whoever asks sends the kill to the site, which keeps the count.
 */
native bool TitanTf2Loadout_StrangeKill(int client, int defindex);

/** The player just got weapons or hats of their TF2 loadout or the random event (about 0.2 s after a spawn or resupply). */
forward void TitanTf2Loadout_OnGiven(int client);

/** TitanTf2Loadout_HasKillstreak, false without titan-tf2loadout. */
stock bool TitanTf2Loadout_KeepsKillstreak(int client, int weapon)
{
	return GetFeatureStatus(FeatureType_Native, "TitanTf2Loadout_HasKillstreak") == FeatureStatus_Available
		&& TitanTf2Loadout_HasKillstreak(client, weapon);
}

/** TitanTf2Loadout_WeaponSlots, 0 without titan-tf2loadout. */
stock int TitanTf2Loadout_FindSlots(int client)
{
	return GetFeatureStatus(FeatureType_Native, "TitanTf2Loadout_WeaponSlots") == FeatureStatus_Available
		? TitanTf2Loadout_WeaponSlots(client) : 0;
}

/** TitanTf2Loadout_IsRandom, false without titan-tf2loadout. */
stock bool TitanTf2Loadout_RandomRuns()
{
	return GetFeatureStatus(FeatureType_Native, "TitanTf2Loadout_IsRandom") == FeatureStatus_Available
		&& TitanTf2Loadout_IsRandom();
}

/** TitanTf2Loadout_StrangeKill, false without titan-tf2loadout. */
stock bool TitanTf2Loadout_CountKill(int client, int defindex)
{
	return GetFeatureStatus(FeatureType_Native, "TitanTf2Loadout_StrangeKill") == FeatureStatus_Available
		&& TitanTf2Loadout_StrangeKill(client, defindex);
}

/** TitanTf2Loadout_GetTaunt, false without titan-tf2loadout. */
stock bool TitanTf2Loadout_FindTaunt(int client, int &defindex, char[] effect, int maxlen)
{
	return GetFeatureStatus(FeatureType_Native, "TitanTf2Loadout_GetTaunt") == FeatureStatus_Available
		&& TitanTf2Loadout_GetTaunt(client, defindex, effect, maxlen);
}

public SharedPlugin __pl_titan_tf2loadout =
{
	name = "titan-tf2loadout",
	file = "titan-tf2loadout.smx",
	required = 0,
};

public void __pl_titan_tf2loadout_SetNTVOptional()
{
	MarkNativeAsOptional("TitanTf2Loadout_HasKillstreak");
	MarkNativeAsOptional("TitanTf2Loadout_GetTaunt");
	MarkNativeAsOptional("TitanTf2Loadout_WeaponSlots");
	MarkNativeAsOptional("TitanTf2Loadout_IsRandom");
	MarkNativeAsOptional("TitanTf2Loadout_StrangeKill");
}
