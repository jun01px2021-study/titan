// spy-disguise.sh puts this after `#include <sourcemod>` in its copies of the plugins: a bot counts as a player there.
stock bool Test_IsFake(int client)
{
	return IsClientSourceTV(client) || IsClientReplay(client);
}
#define IsFakeClient(%1) Test_IsFake(%1)
