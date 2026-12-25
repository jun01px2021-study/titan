// titan-economy: the Double XP cheat code in the XP boost display (#264). The
// server doubles the XP (services/game/economy/double-xp.ts); this only shows
// it, from the player section `cheats`. Unlike the other boosts it doubles all
// of an award, after every bonus.

/** Contract DOUBLE_XP_CHEAT_KEY. */
#define DOUBLE_XP_KEY "doublexp"

/** Seconds left of the client's Double XP code, 0 = none. */
int Boosts_CheatLeft(int client)
{
	int count = 0;
	if (!TitanAPI_GetInt(client, "cheats.items.length", count))
	{
		return 0;
	}
	char path[48], key[32];
	for (int i = 0; i < count; i++)
	{
		FormatEx(path, sizeof(path), "cheats.items.%d.key", i);
		if (!TitanAPI_GetString(client, path, key, sizeof(key)) || !StrEqual(key, DOUBLE_XP_KEY))
		{
			continue;
		}
		int until = 0;
		FormatEx(path, sizeof(path), "cheats.items.%d.expiresAt", i);
		TitanAPI_GetInt(client, path, until);
		int left = until - TitanAPI_Now();
		return left > 0 ? left : 0;
	}
	return 0;
}
