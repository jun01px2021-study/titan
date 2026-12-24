// The time the XP supercharge counts (#319): play without a longer break, on
// this server and the Titan servers before it. The API applies the bonus; every
// plugin that shows it goes by these stocks, so chat, HUD and menus agree.
//
// Snapshot section `profile` (packages/game-contract/src/foundation.ts):
//   profile.carriedSeconds   seconds played before this connection, absent = 0
#if defined _titan_supercharge_included
 #endinput
#endif
#define _titan_supercharge_included

#if defined _titan_api_included
/** Seconds the player brought from the servers before (0 = none, or not loaded yet). */
stock int TitanSupercharge_Carried(int client)
{
	int seconds;
	return TitanAPI_GetInt(client, "profile.carriedSeconds", seconds) && seconds > 0 ? seconds : 0;
}
#endif

/** Supercharge time from the connection time (GetClientTime) and the carried seconds. */
stock float TitanSupercharge_Seconds(float connected, int carried)
{
	return carried > 0 ? connected + float(carried) : connected;
}
