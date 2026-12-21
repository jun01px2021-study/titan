// titan-seasonal: the Christmas fog of the weather (weather.sp,
// titantf/titan#1131; legacy CreateFog of titan/event/winter). One controller
// of our own, set on players with `snow` on: the map's fog is never changed, so
// players with `snow` off keep the map's look, and turning it off puts that
// look back. Included before weather.sp.

#define SNOW_FOG_NAME  "titan_snow_fog"
#define MAP_FOG_NAME   "titan_map_fog"

/** The env_fog_controller named `name`, or -1. */
int Weather_FindFog(const char[] name)
{
	char target[64];
	int fog = -1;
	while ((fog = FindEntityByClassname(fog, "env_fog_controller")) != -1)
	{
		GetEntPropString(fog, Prop_Data, "m_iName", target, sizeof(target));
		if (StrEqual(target, name))
		{
			return fog;
		}
	}
	return -1;
}

/** A fog controller of our own (the map's is never changed); fogEnable false = no fog. */
static int Weather_OwnFog(const char[] name, bool fogEnable)
{
	int fog = Weather_FindFog(name);
	if (fog != -1 || !Titan_CanSpawnEntity())
	{
		return fog;
	}
	fog = CreateEntityByName("env_fog_controller");
	if (fog <= MaxClients)
	{
		return -1;
	}
	DispatchKeyValue(fog, "targetname", name);
	DispatchKeyValue(fog, "fogenable", fogEnable ? "1" : "0");
	DispatchKeyValue(fog, "fogblend", "0");
	DispatchKeyValue(fog, "fogcolor", "221 249 241");
	DispatchKeyValue(fog, "fogcolor2", "221 249 241");
	DispatchKeyValueFloat(fog, "fogstart", -100.0);
	DispatchKeyValueFloat(fog, "fogend", 500.0);
	DispatchKeyValueFloat(fog, "fogmaxdensity", 0.10);
	DispatchSpawn(fog);
	if (fogEnable)
	{
		AcceptEntityInput(fog, "TurnOn");
	}
	return fog;
}

/** Legacy CreateFog + SetFogController: the player sees the snow fog (one controller for everyone). */
void Weather_CreateFog(int client)
{
	if (Weather_OwnFog(SNOW_FOG_NAME, true) != -1)
	{
		SetVariantString(SNOW_FOG_NAME);
		AcceptEntityInput(client, "SetFogController");
	}
}

/**
 * Puts the map's own fog back on the player: the map's master controller (the
 * one players start with), named for the input when it has no name, or a
 * controller without fog when the map has none.
 */
void Weather_RestoreFog(int client)
{
	if (Weather_FindFog(SNOW_FOG_NAME) == -1)
	{
		return; // nobody got the snow fog on this map
	}
	char target[64];
	int named = Weather_FindFog(MAP_FOG_NAME);
	int mapFog = named;
	bool master = false;
	int fog = -1;
	while (named == -1 && (fog = FindEntityByClassname(fog, "env_fog_controller")) != -1)
	{
		GetEntPropString(fog, Prop_Data, "m_iName", target, sizeof(target));
		if (StrEqual(target, SNOW_FOG_NAME))
		{
			continue;
		}
		// The game's pick: the first with the Master flag, else the first one.
		bool isMaster = (GetEntProp(fog, Prop_Data, "m_spawnflags") & 1) != 0;
		if (mapFog == -1 || (isMaster && !master))
		{
			mapFog = fog;
			master = isMaster;
		}
	}
	if (mapFog == -1)
	{
		mapFog = Weather_OwnFog(MAP_FOG_NAME, false);
		if (mapFog == -1)
		{
			return;
		}
	}
	GetEntPropString(mapFog, Prop_Data, "m_iName", target, sizeof(target));
	if (target[0] == '\0')
	{
		// Unnamed, so no map logic can target it: a name is safe to add.
		DispatchKeyValue(mapFog, "targetname", MAP_FOG_NAME);
		strcopy(target, sizeof(target), MAP_FOG_NAME);
	}
	SetVariantString(target);
	AcceptEntityInput(client, "SetFogController");
}
