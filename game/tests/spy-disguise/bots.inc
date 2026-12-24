// spy-disguise.sh puts this after `#include <sourcemod>` in its copies of the plugins: a bot counts as a player there.
stock bool Test_IsFake(int client)
{
	return IsClientSourceTV(client) || IsClientReplay(client);
}
/** GetClientTime fails for a bot; spy-disguise.sh puts this in its place in titan-hud. */
stock float Test_Time(int client)
{
	return IsClientInGame(client) ? GetGameTime() : 0.0;
}
#define IsFakeClient(%1) Test_IsFake(%1)
