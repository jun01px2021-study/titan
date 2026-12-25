// A player's campaign contracts, read from their snapshot (section `challenges`,
// titan-challenges): for plugins that send or announce one kind of progress.
// Needs <titan/api> first.
#if defined _titan_common_campaign_included
 #endinput
#endif
#define _titan_common_campaign_included

/** Contracts looked at: as many as titan-challenges keeps (CHALLENGES_MAX). */
#define TITAN_CAMPAIGN_MAX 96

/** What is at `at` ("challenges.items.0") counts `module`, is not done and has its rule. */
stock bool Titan_CampaignCounts(int client, const char[] at, const char[] module)
{
	char path[72], code[48];
	FormatEx(path, sizeof(path), "%s.module", at);
	if (!TitanAPI_GetString(client, path, code, sizeof(code)) || !StrEqual(code, module))
	{
		return false;
	}
	int goal = 0, progress = 0;
	FormatEx(path, sizeof(path), "%s.goal", at);
	TitanAPI_GetInt(client, path, goal);
	FormatEx(path, sizeof(path), "%s.progress", at);
	TitanAPI_GetInt(client, path, progress);
	if (progress >= goal)
	{
		return false;
	}
	FormatEx(path, sizeof(path), "%s.filter", at);
	JSON filter = TitanAPI_GetJSON(client, path);
	if (filter == null)
	{
		return false;
	}
	delete filter;
	return true;
}

/**
 * The player has an unfinished campaign contract that counts law code `module`,
 * itself or with one of its objectives (#248),
 * with its rule loaded, so titan-challenges can count it. False while the
 * snapshot is on its way or came from the cache.
 */
stock bool Titan_HasCampaignModule(int client, const char[] module)
{
	int count = TitanAPI_GetArrayLength(client, "challenges.items");
	char path[64];
	for (int i = 0; i < count && i < TITAN_CAMPAIGN_MAX; i++)
	{
		FormatEx(path, sizeof(path), "challenges.items.%d", i);
		if (Titan_CampaignCounts(client, path, module))
		{
			return true;
		}
		FormatEx(path, sizeof(path), "challenges.items.%d.objectives", i);
		int objectives = TitanAPI_GetArrayLength(client, path);
		for (int n = 0; n < objectives; n++)
		{
			FormatEx(path, sizeof(path), "challenges.items.%d.objectives.%d", i, n);
			if (Titan_CampaignCounts(client, path, module))
			{
				return true;
			}
		}
	}
	return false;
}
