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

/** The player just got weapons or hats of their TF2 loadout (about 0.2 s after a spawn or resupply). */
forward void TitanTf2Loadout_OnGiven(int client);

/** TitanTf2Loadout_HasKillstreak, false without titan-tf2loadout. */
stock bool TitanTf2Loadout_KeepsKillstreak(int client, int weapon)
{
	return GetFeatureStatus(FeatureType_Native, "TitanTf2Loadout_HasKillstreak") == FeatureStatus_Available
		&& TitanTf2Loadout_HasKillstreak(client, weapon);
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
}
