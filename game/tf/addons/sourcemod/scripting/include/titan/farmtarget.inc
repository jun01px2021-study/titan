// A Steam account of ours when it plays on the Idle server as a target to farm strange weapons on
// (titantf/titan#1950). Steam counts kills of real players only, so this is a real player and not a TF2 bot.
// titan-server answers (titan-server/farm-target.sp). It is not one of the players: every count, list, vote and
// reward leaves it out. The native is optional in every plugin: without titan-server nobody is the target.
#if defined _titan_farmtarget_included
 #endinput
#endif
#define _titan_farmtarget_included

#if defined TITAN_FARMTARGET_OWNER
/** titan-server asks itself. */
stock bool TitanFarmTarget_Is(int client)
{
	return FarmTarget_Is(client);
}
#else
/** Is this connected client our own Steam account, here as a target? */
native bool Titan_IsFarmTarget(int client);

stock bool TitanFarmTarget_Is(int client)
{
	return client > 0 && client <= MaxClients
		&& GetFeatureStatus(FeatureType_Native, "Titan_IsFarmTarget") == FeatureStatus_Available && Titan_IsFarmTarget(client);
}

public SharedPlugin __pl_titan_farmtarget = { name = "titan-farmtarget", file = "titan-server.smx", required = 0, };

public void __pl_titan_farmtarget_SetNTVOptional()
{
	MarkNativeAsOptional("Titan_IsFarmTarget");
}
#endif
