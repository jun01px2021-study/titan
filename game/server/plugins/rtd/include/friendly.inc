// What RTD uses of "[TF2] Friendly Mode", titantf/titan#1813: friendly players take no
// damage from perks. RTD builds without this file too, but then it skips that check. The native is optional.
#if defined _friendly_included
  #endinput
#endif
#define _friendly_included

native bool TF2Friendly_IsFriendly(int client);

public SharedPlugin __pl_tf2friendly =
{
	name = "[TF2] Friendly Mode",
	file = "friendly.smx",
	required = 0,
};

public void __pl_tf2friendly_SetNTVOptional()
{
	MarkNativeAsOptional("TF2Friendly_IsFriendly");
}
