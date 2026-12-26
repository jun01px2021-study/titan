// Steam Workshop maps in the map vote (titantf/titan#2299).
//
// The map list names a Workshop map "workshop_<id>": a "/" cannot be part of a KeyValues section that UMC jumps to.
// The game knows the same map as "workshop/<id>", and while it runs as "workshop/<name>.ugc<id>". Lists, votes,
// nominations and forwards keep the list's name; only what the game is asked or told gets the game's name.
#if defined _umc_workshop_included
	#endinput
#endif
#define _umc_workshop_included

#define UMC_WORKSHOP_ID_LENGTH 24

/** `text` is a Workshop id: digits only. */
stock bool UMC_IsWorkshopId(const char[] text)
{
	int len = strlen(text);
	for (int i = 0; i < len; i++)
	{
		if (!IsCharNumeric(text[i]))
		{
			return false;
		}
	}
	return len > 0 && len < UMC_WORKSHOP_ID_LENGTH;
}

/** The id of "workshop_<id>", "workshop/<id>" or "workshop/<name>.ugc<id>"; false for every other map. */
stock bool UMC_WorkshopId(const char[] map, char[] id, int maxlen)
{
	if (strncmp(map, "workshop", 8, false) != 0 || (map[8] != '_' && map[8] != '/'))
	{
		return false;
	}
	int start = 9;
	if (map[8] == '/')
	{
		int ugc = StrContains(map, ".ugc", false);
		if (ugc != -1)
		{
			start = ugc + 4;
		}
	}
	if (!UMC_IsWorkshopId(map[start]))
	{
		return false;
	}
	strcopy(id, maxlen, map[start]);
	return true;
}

/** The name the game takes: "workshop/<id>" for a Workshop map, every other map as it is. */
stock void UMC_GameMap(const char[] map, char[] buffer, int maxlen)
{
	char id[UMC_WORKSHOP_ID_LENGTH];
	if (UMC_WorkshopId(map, id, sizeof(id)))
	{
		FormatEx(buffer, maxlen, "workshop/%s", id);
		return;
	}
	strcopy(buffer, maxlen, map);
}

/** The name in the map list: "workshop_<id>" for a Workshop map, every other map as it is. */
stock void UMC_ListMap(const char[] map, char[] buffer, int maxlen)
{
	char id[UMC_WORKSHOP_ID_LENGTH];
	if (UMC_WorkshopId(map, id, sizeof(id)))
	{
		FormatEx(buffer, maxlen, "workshop_%s", id);
		return;
	}
	strcopy(buffer, maxlen, map);
}

/** IsMapValid for a name of the map list. */
stock bool UMC_IsGameMap(const char[] map)
{
	char name[PLATFORM_MAX_PATH];
	UMC_GameMap(map, name, sizeof(name));
	return IsMapValid(name);
}

/** The running map under its name in the map list. */
stock void UMC_CurrentMap(char[] buffer, int maxlen)
{
	char map[PLATFORM_MAX_PATH];
	GetCurrentMap(map, sizeof(map));
	UMC_ListMap(map, buffer, maxlen);
}
