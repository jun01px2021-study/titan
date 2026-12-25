// titan-server: maps an idle server only borrows (titantf/titan#1814).
// On bowl_alley_rc1 the RED spawn points are in closed rooms, because the Bowling plugin puts its pins
// there. An idle server runs without that plugin, so a RED player could never leave: there the points go to
// the alley, in the open, where players and bots of both teams meet. Other servers keep the map as it is.
// A new round makes the points again, so they are moved as they spawn too.

/** Free floor of the alley, with room for a player on each; they look to where BLU spawns. */
static const float s_IdleAlleyRed[][3] =
{
	{ -220.0, 1450.0, 6.0 }, { -40.0, 1450.0, 6.0 }, { 140.0, 1450.0, 6.0 },
	{ -220.0, 1550.0, 6.0 }, { -40.0, 1550.0, 6.0 }, { 140.0, 1550.0, 6.0 },
	{ -220.0, 1650.0, 6.0 }, { -40.0, 1650.0, 6.0 }, { 140.0, 1650.0, 6.0 }
};

static int s_IdleAlleyNext;

/** Called by idle.sp when the idle settings go on, before anybody spawns on the map. */
void IdleMaps_Apply()
{
	if (!IdleMaps_IsAlley())
	{
		return;
	}
	int moved, entity = -1;
	while ((entity = FindEntityByClassname(entity, "info_player_teamspawn")) != -1)
	{
		moved += IdleMaps_Move(entity) ? 1 : 0;
	}
	LogMessage("Idle server: %d RED spawn points moved out of the closed rooms", moved);
}

void IdleMaps_OnEntityCreated(int entity, const char[] classname)
{
	if (g_cvIdle != null && g_cvIdle.BoolValue && StrEqual(classname, "info_player_teamspawn") && IdleMaps_IsAlley())
	{
		SDKHook(entity, SDKHook_SpawnPost, IdleMaps_OnPointSpawned);
	}
}

public void IdleMaps_OnPointSpawned(int entity)
{
	IdleMaps_Move(entity);
}

static bool IdleMaps_IsAlley()
{
	char map[PLATFORM_MAX_PATH];
	GetCurrentMap(map, sizeof(map));
	return StrEqual(map, "bowl_alley_rc1", false);
}

static bool IdleMaps_Move(int point)
{
	// The team the map gives it: m_iTeamNum is not set yet while it spawns.
	if (GetEntProp(point, Prop_Data, "m_iInitialTeamNum") != view_as<int>(TFTeam_Red))
	{
		return false;
	}
	TeleportEntity(point, s_IdleAlleyRed[s_IdleAlleyNext], { 0.0, 270.0, 0.0 }, NULL_VECTOR);
	s_IdleAlleyNext = (s_IdleAlleyNext + 1) % sizeof(s_IdleAlleyRed);
	return true;
}
