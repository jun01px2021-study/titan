// titan-hunt: which part of the map the card is in, for the last clue of the
// hunt page. Read once, when the card is placed.

/** The nearest `classname` to `at`, or `best` when that is nearer (HUNT_NOWHERE: nothing yet). */
static float Clue_Nearest(const char[] classname, const float at[3], float best)
{
	float pos[3];
	int ent = -1;
	while ((ent = FindEntityByClassname(ent, classname)) != -1)
	{
		GetEntPropVector(ent, Prop_Data, "m_vecAbsOrigin", pos);
		float distance = GetVectorDistance(at, pos);
		if (best < 0.0 || distance < best)
		{
			best = distance;
		}
	}
	return best;
}

/** The nearest intel or capture zone (a brush: its middle, not its origin). */
static float Clue_Flag(const float at[3])
{
	float best = Clue_Nearest("item_teamflag", at, HUNT_NOWHERE);
	float pos[3];
	int ent = -1;
	while ((ent = FindEntityByClassname(ent, "func_capturezone")) != -1)
	{
		TitanSpots_EntCenter(ent, pos);
		float distance = GetVectorDistance(at, pos);
		if (best < 0.0 || distance < best)
		{
			best = distance;
		}
	}
	return best;
}

/** Fill g_Side, g_Cover and g_Near for g_Spot. Call it right after TitanSpots_Find, which reads the spawns. */
void Clue_Read()
{
	float red = g_bTitanSpotsSpawn[0] ? GetVectorDistance(g_Spot, g_flTitanSpotsSpawn[0]) : HUNT_NOWHERE;
	float blu = g_bTitanSpotsSpawn[1] ? GetVectorDistance(g_Spot, g_flTitanSpotsSpawn[1]) : HUNT_NOWHERE;
	Hunt_Side(red, blu, g_Side, sizeof(g_Side));

	strcopy(g_Cover, sizeof(g_Cover), TitanSpots_IsOutdoor(g_Spot) ? "outside" : "inside");

	static const char packs[][] =
	{
		"item_healthkit_small", "item_healthkit_medium", "item_healthkit_full",
		"item_ammopack_small", "item_ammopack_medium", "item_ammopack_full",
	};
	float pickup = HUNT_NOWHERE;
	for (int i = 0; i < sizeof(packs); i++)
	{
		pickup = Clue_Nearest(packs[i], g_Spot, pickup);
	}
	float cart = Clue_Nearest("mapobj_cart_dispenser", g_Spot, HUNT_NOWHERE);
	if (cart >= 0.0)
	{
		cart = Clue_Nearest("path_track", g_Spot, cart); // its track counts too
	}
	float point = Clue_Nearest("team_control_point", g_Spot, HUNT_NOWHERE);
	float spawn = Clue_Nearest("info_player_teamspawn", g_Spot, HUNT_NOWHERE);
	Hunt_Near(point, Clue_Flag(g_Spot), cart, pickup, spawn, g_Near, sizeof(g_Near));
}
