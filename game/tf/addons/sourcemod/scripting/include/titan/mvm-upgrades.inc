// MvM upgrades on a weapon that takes the place of a player's own
// (titantf/titan#1647): a robot's, a giant's, a Legend's or one from their
// Titan loadout. titan-mvm does it (autoupgrade-carry.sp).
#if defined _titan_mvm_upgrades_included
 #endinput
#endif
#define _titan_mvm_upgrades_included

/**
 * Puts every upgrade the player bought for the weapon's slot on the weapon, on
 * top of the stats it has. What does not fit is paid back. Call it for each new
 * weapon entity, once it has its own stats and the x1000 ones and is in the
 * player's hands, before its ammo is filled. Nothing happens outside MvM.
 *
 * @return True when the player has upgrades for that slot.
 */
native bool TitanMvm_CarryUpgrades(int client, int weapon);

/** TitanMvm_CarryUpgrades, false without titan-mvm. */
stock bool TitanMvm_Carry(int client, int weapon)
{
	return GetFeatureStatus(FeatureType_Native, "TitanMvm_CarryUpgrades") == FeatureStatus_Available
		&& TitanMvm_CarryUpgrades(client, weapon);
}

/**
 * All upgrades of the player were refunded (the station's button, the Change
 * Class item). A custom weapon they have still has them: give a new one.
 */
forward void TitanMvm_OnUpgradesRefunded(int client);

public SharedPlugin __pl_titan_mvm_upgrades =
{
	name = "titan-mvm",
	file = "titan-mvm.smx",
	required = 0,
};

public void __pl_titan_mvm_upgrades_SetNTVOptional()
{
	MarkNativeAsOptional("TitanMvm_CarryUpgrades");
}
