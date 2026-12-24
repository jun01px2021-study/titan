// titan-mvm: the mission a player asked for with "Challenge now" on the website
// (titantf/titan#1894). titan-server/challenge.sp keeps it in `titan_challenge`
// as "<id> <until> <map> <mission or ->" and changes the map; on that map this
// mission is loaded instead of a random one. A mission that is not in the list
// of this server (staff have it off) is not loaded.

/** Its place in the map's missions, or -1: pick one as always. */
int Challenge_MissionIn(ArrayList list)
{
	char wanted[256], parts[4][PLATFORM_MAX_PATH], map[PLATFORM_MAX_PATH];
	ConVar cvar = FindConVar("titan_challenge");
	if (cvar == null)
	{
		return -1;
	}
	cvar.GetString(wanted, sizeof(wanted));
	if (ExplodeString(wanted, " ", parts, sizeof(parts), sizeof(parts[])) != sizeof(parts) || GetTime() > StringToInt(parts[1]))
	{
		return -1;
	}
	GetCurrentMap(map, sizeof(map));
	if (!StrEqual(map, parts[2], false) || StrEqual(parts[3], "-"))
	{
		return -1;
	}
	int index = Mission_FindName(list, parts[3]);
	if (index == -1)
	{
		LogMessage("Challenge %s: this server does not play the mission %s.", parts[0], parts[3]);
	}
	return index;
}
