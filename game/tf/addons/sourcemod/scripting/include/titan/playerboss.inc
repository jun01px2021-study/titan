// A player who used a "Be the …" item (#1229) is a boss until they die or the
// round ends. What they do as the boss earns nothing: every plugin that pays
// for a kill or for damage, or counts it, asks Titan_IsPlayerBoss first.
// Without titan-consumables nobody is one.
#if defined _titan_playerboss_included
 #endinput
#endif
#define _titan_playerboss_included

/** `client` is a boss through a "Be the …" item now. Still true in the player_death of a player they kill. */
native bool TitanConsumables_IsPlayerBoss(int client);

public SharedPlugin __pl_titan_playerboss =
{
	name = "titan-playerboss",
	file = "titan-consumables.smx",
	required = 0,
};

public void __pl_titan_playerboss_SetNTVOptional()
{
	MarkNativeAsOptional("TitanConsumables_IsPlayerBoss");
}

/** TitanConsumables_IsPlayerBoss, and false when titan-consumables is not loaded. */
stock bool Titan_IsPlayerBoss(int client)
{
	return client > 0 && client <= MaxClients
		&& GetFeatureStatus(FeatureType_Native, "TitanConsumables_IsPlayerBoss") == FeatureStatus_Available
		&& TitanConsumables_IsPlayerBoss(client);
}
