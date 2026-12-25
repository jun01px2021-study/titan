// titan-tanks: may the mode run on this server and map now?

/** Why it cannot run here, or true. */
bool Server_CanRun(char[] reason, int maxlen)
{
	char path[PLATFORM_MAX_PATH], map[PLATFORM_MAX_PATH];
	GetCurrentMap(path, sizeof(path));
	GetMapDisplayName(path, map, sizeof(map));
	if (Titan_IsMvM())
	{
		strcopy(reason, maxlen, "this is Mann vs. Machine");
		return false;
	}
	if (TitanNoPay_Is())
	{
		strcopy(reason, maxlen, "this is an Idle or Sandbox server");
		return false;
	}
	if (!Rules_MapOk(map))
	{
		strcopy(reason, maxlen, "it needs a koth, cp, pl, plr, ctf or sd map");
		return false;
	}
	char mode[64];
	if (GetFeatureStatus(FeatureType_Native, "TitanMode_GetId") == FeatureStatus_Available)
	{
		TitanMode_GetId(mode, sizeof(mode));
	}
	if (!Rules_ModeOk(mode))
	{
		FormatEx(reason, maxlen, "another game mode runs here (%s)", mode);
		return false;
	}
	char other[32];
	if (TitanEventMode_OtherRuns(other, sizeof(other)))
	{
		FormatEx(reason, maxlen, "another event runs here, %s stop ends it", other);
		return false;
	}
	ConVar type = FindConVar("sm_servertype");
	if (type != null)
	{
		type.GetString(mode, sizeof(mode));
		if (StrContains(mode, "Zombie", false) != -1)
		{
			strcopy(reason, maxlen, "a zombie mode runs here");
			return false;
		}
	}
	if (FindEntityByClassname(-1, "tf_logic_arena") != -1)
	{
		strcopy(reason, maxlen, "nobody comes back in arena");
		return false;
	}
	return true;
}

/** Players' buildings go at the start: a tank cannot build, and a Sentry Gun would guard a place for nothing. */
void Server_ClearBuildings()
{
	int building = -1;
	while ((building = FindEntityByClassname(building, "obj_*")) != -1)
	{
		if (HasEntProp(building, Prop_Send, "m_hBuilder") && GetEntPropEnt(building, Prop_Send, "m_hBuilder") != -1)
		{
			SetVariantInt(9999);
			AcceptEntityInput(building, "RemoveHealth");
		}
	}
}
