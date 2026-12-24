// What RTD uses of "Friendly Simple", titantf/titan#1813: friendly players take no
// damage from perks. RTD builds without this file too, but then it skips that check. The native is optional.
#if defined _friendlysimple_included
  #endinput
#endif
#define _friendlysimple_included

native bool FriendlySimple_IsFriendly(int client);

public SharedPlugin __pl_friendlysimple =
{
	name = "Friendly Simple",
	file = "friendlysimple.smx",
	required = 0,
};

public void __pl_friendlysimple_SetNTVOptional()
{
	MarkNativeAsOptional("FriendlySimple_IsFriendly");
}
