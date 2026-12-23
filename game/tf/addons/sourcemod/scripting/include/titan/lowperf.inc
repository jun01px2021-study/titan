// Low Performance Mode (the account setting `lowPerformance`, titantf/titan#1646): a player with
// a slow PC is not sent Titan's heavy effects: pets, trails, robot and title effects, fireworks,
// snow. Theirs alone; everyone else sees them. titan-api answers `hideEffects` and `snow` as
// hidden for such a player, so whatever reads those two needs nothing else.
#if defined _titan_lowperf_included
 #endinput
#endif
#define _titan_lowperf_included

#include <titan/api>

/** What a command says that would show one of those effects again. */
#define TITAN_LOWPERF_TEXT "Low Performance Mode hides this. Turn it off in !settings, General."

/** Whether the player has it on. Only with titan-api loaded; cache it for a SetTransmit hook. */
stock bool Titan_IsLowPerformance(int client)
{
	int on;
	return TitanAPI_GetSetting(client, "lowPerformance", on) && on != 0;
}

/** For a SetTransmit hook: without this flag the hook decides, else the game always sends it. */
stock void Titan_LetHookDecide(int entity)
{
	int flags = GetEdictFlags(entity);
	if (flags & FL_EDICT_ALWAYS)
	{
		SetEdictFlags(entity, flags & ~FL_EDICT_ALWAYS);
	}
}
