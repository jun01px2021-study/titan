// farm-perks.sh puts this after `#include <sourcemod>` in its copies of titan-api and achievement_strange: the bot
// "Farm Player" counts as a player there, with a made-up Steam ID and an address that belongs to nobody.
stock bool Test_IsFake(int client)
{
	char name[MAX_NAME_LENGTH];
	GetClientName(client, name, sizeof(name));
	return IsFakeClient(client) && StrContains(name, "Farm Player") == -1;
}

stock bool Test_AuthId(int client, char[] buffer, int maxlen)
{
	if (Test_IsFake(client))
	{
		return false;
	}
	strcopy(buffer, maxlen, "76561198000004321");
	return true;
}
#define IsFakeClient(%1) Test_IsFake(%1)
