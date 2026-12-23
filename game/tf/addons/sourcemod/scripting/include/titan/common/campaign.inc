// A player's campaign contracts, read from their snapshot (section `challenges`,
// titan-challenges): for plugins that send or announce one kind of progress.
// Needs <titan/api> first.
#if defined _titan_common_campaign_included
 #endinput
#endif
#define _titan_common_campaign_included

/** Objectives looked at; titan-challenges keeps no more either. */
#define TITAN_CAMPAIGN_MAX 60

/**
 * The player has an unfinished campaign contract that counts law code `module`,
 * with its rule loaded, so titan-challenges can count it. False while the
 * snapshot is on its way or came from the cache.
 */
stock bool Titan_HasCampaignModule(int client, const char[] module)
{
	int count = TitanAPI_GetArrayLength(client, "challenges.items");
	char path[64], code[48];
	for (int i = 0; i < count && i < TITAN_CAMPAIGN_MAX; i++)
	{
		Format(path, sizeof(path), "challenges.items.%d.module", i);
		if (!TitanAPI_GetString(client, path, code, sizeof(code)) || !StrEqual(code, module))
		{
			continue;
		}
		int goal = 0, progress = 0;
		Format(path, sizeof(path), "challenges.items.%d.goal", i);
		TitanAPI_GetInt(client, path, goal);
		Format(path, sizeof(path), "challenges.items.%d.progress", i);
		TitanAPI_GetInt(client, path, progress);
		if (progress >= goal)
		{
			continue;
		}
		Format(path, sizeof(path), "challenges.items.%d.filter", i);
		JSON filter = TitanAPI_GetJSON(client, path);
		if (filter != null)
		{
			delete filter;
			return true;
		}
	}
	return false;
}
