// Spot checks for include/titan/spots.inc (titantf/titan#948): ground, hull,
// water, spawn rooms, hurt triggers, objectives, players, spacing, team side,
// cover, and the two fallback sources (near a player, near a health or ammo pack).
#if defined _titan_spots_check_included
 #endinput
#endif
#define _titan_spots_check_included

#define TITAN_SPOTS_ROOMS 0   // func_respawnroom
#define TITAN_SPOTS_HURTS 1   // trigger_hurt that does damage
#define TITAN_SPOTS_TRIGGERS 128

stock int g_iTitanSpotsTriggers[2][TITAN_SPOTS_TRIGGERS];
stock int g_iTitanSpotsTriggerCount[2];

stock void TitanSpots_EntCenter(int ent, float pos[3])
{
	GetEntPropVector(ent, Prop_Data, "m_vecAbsOrigin", pos);
	if (HasEntProp(ent, Prop_Send, "m_vecMins"))
	{
		float mins[3], maxs[3];
		GetEntPropVector(ent, Prop_Send, "m_vecMins", mins);
		GetEntPropVector(ent, Prop_Send, "m_vecMaxs", maxs);
		for (int i = 0; i < 3; i++)
		{
			pos[i] += (mins[i] + maxs[i]) * 0.5;
		}
	}
}

stock bool TitanSpots_IsDisabled(int ent)
{
	return HasEntProp(ent, Prop_Data, "m_bDisabled") && GetEntProp(ent, Prop_Data, "m_bDisabled") != 0;
}

/** Objective positions, spawn rooms, hurt triggers and the two teams' spawn centres, read once per search. */
stock void TitanSpots_ReadMap()
{
	static const char triggers[][] = { "func_respawnroom", "trigger_hurt" };
	for (int k = 0; k < 2; k++)
	{
		g_iTitanSpotsTriggerCount[k] = 0;
		int ent = -1;
		while ((ent = FindEntityByClassname(ent, triggers[k])) != -1 && g_iTitanSpotsTriggerCount[k] < TITAN_SPOTS_TRIGGERS)
		{
			// A spawn room that is off for now (a later stage's, #1265) is still a room behind a spawn door.
			if (k == TITAN_SPOTS_HURTS && (TitanSpots_IsDisabled(ent) || GetEntPropFloat(ent, Prop_Data, "m_flDamage") <= 0.0))
			{
				continue;
			}
			g_iTitanSpotsTriggers[k][g_iTitanSpotsTriggerCount[k]++] = ent;
		}
	}
	static const char objectives[][] = {
		"team_control_point", "item_teamflag", "func_capturezone", "trigger_capture_area",
		"mapobj_cart_dispenser", "tank_boss", "func_passtime_goal", "passtime_ball",
	};
	g_iTitanSpotsObjectiveCount = 0;
	for (int c = 0; c < sizeof(objectives); c++)
	{
		int ent = -1;
		while ((ent = FindEntityByClassname(ent, objectives[c])) != -1 && g_iTitanSpotsObjectiveCount < TITAN_SPOTS_OBJECTIVES)
		{
			TitanSpots_EntCenter(ent, g_flTitanSpotsObjectives[g_iTitanSpotsObjectiveCount++]);
		}
	}
	float sum[2][3];
	int count[2];
	int ent = -1;
	while ((ent = FindEntityByClassname(ent, "info_player_teamspawn")) != -1)
	{
		int team = GetEntProp(ent, Prop_Send, "m_iTeamNum") - 2; // TFTeam_Red = 2, TFTeam_Blue = 3
		if (team < 0 || team > 1 || TitanSpots_IsDisabled(ent))
		{
			continue;
		}
		float pos[3];
		GetEntPropVector(ent, Prop_Data, "m_vecAbsOrigin", pos);
		AddVectors(sum[team], pos, sum[team]);
		count[team]++;
	}
	for (int t = 0; t < 2; t++)
	{
		g_bTitanSpotsSpawn[t] = count[t] > 0;
		if (count[t] > 0)
		{
			ScaleVector(sum[t], 1.0 / float(count[t]));
			g_flTitanSpotsSpawn[t] = sum[t];
		}
	}
}

public bool TitanSpots_TraceWorld(int entity, int mask)
{
	return entity == 0 || entity > MaxClients;
}

/** Ground under `pos` (within 48 up, 160 down) on a walkable slope; `ground` is the floor point. */
stock bool TitanSpots_Ground(const float pos[3], float ground[3])
{
	float start[3], end[3], normal[3];
	start = pos;
	start[2] += 48.0;
	end = pos;
	end[2] -= 160.0;
	TR_TraceRayFilter(start, end, MASK_PLAYERSOLID, RayType_EndPoint, TitanSpots_TraceWorld);
	if (!TR_DidHit() || TR_StartSolid())
	{
		return false;
	}
	TR_GetEndPosition(ground);
	TR_GetPlaneNormal(INVALID_HANDLE, normal);
	return normal[2] >= 0.7;
}

/** Within `margin` of the player hull at `pos`: a spawn room, on or off (TITAN_SPOTS_ROOMS), or an enabled damaging hurt trigger (TITAN_SPOTS_HURTS). */
stock bool TitanSpots_InTrigger(const float pos[3], int kind, float margin)
{
	float mins[3], maxs[3];
	mins[0] = -24.0 - margin;
	mins[1] = -24.0 - margin;
	mins[2] = -margin;
	maxs[0] = 24.0 + margin;
	maxs[1] = 24.0 + margin;
	maxs[2] = 82.0 + margin;
	for (int i = 0; i < g_iTitanSpotsTriggerCount[kind]; i++)
	{
		int ent = g_iTitanSpotsTriggers[kind][i];
		if (!IsValidEntity(ent))
		{
			continue;
		}
		TR_ClipRayHullToEntity(pos, pos, mins, maxs, MASK_ALL, ent);
		if (TR_StartSolid() || TR_DidHit())
		{
			return true;
		}
	}
	return false;
}

stock bool TitanSpots_IsMvMRobot(int client)
{
	return Titan_IsMvM() && IsFakeClient(client);
}

/** Every check on one candidate. Fills `spot` with the floor point on success. */
stock bool TitanSpots_Check(const float pos[3], const TitanSpotOptions opt, const float taken[][3], int takenCount, float spot[3])
{
	static const float hullMins[3] = { -24.0, -24.0, 0.0 };
	static const float hullMaxs[3] = { 24.0, 24.0, 82.0 };
	if (!TitanSpots_Ground(pos, spot))
	{
		g_iTitanSpotsRejects[TitanSpotReject_Ground]++;
		return false;
	}
	float up[3];
	up = spot;
	up[2] += 4.0;
	TR_TraceHull(up, up, hullMins, hullMaxs, MASK_PLAYERSOLID);
	if (TR_DidHit() || TR_StartSolid() || TR_PointOutsideWorld(up))
	{
		g_iTitanSpotsRejects[TitanSpotReject_Hull]++;
		return false;
	}
	up[2] += 12.0;
	if (TR_GetPointContents(up) & MASK_WATER)
	{
		g_iTitanSpotsRejects[TitanSpotReject_Water]++;
		return false;
	}
	if (TitanSpots_InTrigger(spot, TITAN_SPOTS_ROOMS, 96.0))
	{
		g_iTitanSpotsRejects[TitanSpotReject_SpawnRoom]++;
		return false;
	}
	if (TitanSpots_InTrigger(spot, TITAN_SPOTS_HURTS, 96.0))
	{
		g_iTitanSpotsRejects[TitanSpotReject_Hurt]++;
		return false;
	}
	for (int i = 0; i < g_iTitanSpotsObjectiveCount; i++)
	{
		if (GetVectorDistance(spot, g_flTitanSpotsObjectives[i]) < opt.objectiveClear)
		{
			g_iTitanSpotsRejects[TitanSpotReject_Objective]++;
			return false;
		}
	}
	for (int client = 1; client <= MaxClients; client++)
	{
		if (!IsClientInGame(client) || !IsPlayerAlive(client) || TitanSpots_IsMvMRobot(client))
		{
			continue;
		}
		float at[3];
		GetClientAbsOrigin(client, at);
		if (GetVectorDistance(spot, at) < opt.playerClear)
		{
			g_iTitanSpotsRejects[TitanSpotReject_Player]++;
			return false;
		}
	}
	for (int i = 0; i < takenCount; i++)
	{
		if (GetVectorDistance(spot, taken[i]) < opt.minSpacing)
		{
			g_iTitanSpotsRejects[TitanSpotReject_Spacing]++;
			return false;
		}
	}
	for (int i = 0; i < g_iTitanSpotsRecentCount; i++)
	{
		if (GetVectorDistance(spot, g_flTitanSpotsRecent[i]) < opt.minSpacing)
		{
			g_iTitanSpotsRejects[TitanSpotReject_Spacing]++;
			return false;
		}
	}
	if (!TitanSpots_SideOk(spot, opt.side))
	{
		g_iTitanSpotsRejects[TitanSpotReject_Side]++;
		return false;
	}
	if (opt.cover != TitanSpotCover_Any && TitanSpots_IsOutdoor(spot) != (opt.cover == TitanSpotCover_Outdoor))
	{
		g_iTitanSpotsRejects[TitanSpotReject_Cover]++;
		return false;
	}
	return true;
}

/** Fair: the nearer spawn is at least 60% as far as the other one. */
stock bool TitanSpots_SideOk(const float spot[3], TitanSpotSide side)
{
	if (side == TitanSpotSide_Any || !g_bTitanSpotsSpawn[0] || !g_bTitanSpotsSpawn[1] || Titan_IsMvM())
	{
		return true;
	}
	float red = GetVectorDistance(spot, g_flTitanSpotsSpawn[0]);
	float blu = GetVectorDistance(spot, g_flTitanSpotsSpawn[1]);
	switch (side)
	{
		case TitanSpotSide_Red: return red < blu;
		case TitanSpotSide_Blue: return blu < red;
	}
	float near = red < blu ? red : blu;
	float far = red < blu ? blu : red;
	return far <= 0.0 || near / far >= 0.6;
}

/** Open sky straight above (or nothing at all up to the map's top). */
stock bool TitanSpots_IsOutdoor(const float spot[3])
{
	float start[3], end[3];
	start = spot;
	start[2] += 72.0;
	end = start;
	end[2] += 16384.0;
	TR_TraceRayFilter(start, end, MASK_SOLID_BRUSHONLY, RayType_EndPoint, TitanSpots_TraceWorld);
	return !TR_DidHit() || (TR_GetSurfaceFlags() & SURF_SKY) != 0;
}

/**
 * A point 96..320 units from `origin` that a player could walk to in a straight
 * line. A wall on the way shortens the step (indoor maps without a nav mesh
 * would fail most steps otherwise); under 96 units is no step.
 */
stock bool TitanSpots_StepFrom(const float origin[3], float out[3])
{
	static const float mins[3] = { -16.0, -16.0, 0.0 };
	static const float maxs[3] = { 16.0, 16.0, 48.0 };
	float start[3], end[3];
	start = origin;
	start[2] += 18.0;
	float angle = GetRandomFloat(0.0, 6.283185);
	float dist = GetRandomFloat(96.0, 320.0);
	end = start;
	end[0] += Cosine(angle) * dist;
	end[1] += Sine(angle) * dist;
	TR_TraceHullFilter(start, end, mins, maxs, MASK_PLAYERSOLID_BRUSHONLY, TitanSpots_TraceWorld);
	if (TR_StartSolid())
	{
		return false;
	}
	TR_GetEndPosition(out);
	float walked = GetVectorDistance(start, out) - 16.0;
	if (walked < 96.0)
	{
		return false;
	}
	out = start;
	out[0] += Cosine(angle) * walked;
	out[1] += Sine(angle) * walked;
	return true;
}

/**
 * One to three steps in a row from `origin`, each landing on the floor, so the
 * fallbacks reach past the room a pack or player is in (on a map without a nav
 * mesh most packs sit in the bases, which the fair-side check turns down).
 */
stock bool TitanSpots_Walk(const float origin[3], float out[3])
{
	float at[3], next[3];
	at = origin;
	int steps = 0;
	for (int hop = GetRandomInt(1, 3); hop > 0; hop--)
	{
		if (!TitanSpots_StepFrom(at, next) || !TitanSpots_Ground(next, at))
		{
			break;
		}
		steps++;
	}
	out = at;
	return steps > 0;
}

/** A random alive player on the ground (MvM robots and players in a spawn room do not count). */
stock int TitanSpots_RandomPlayer()
{
	int list[MAXPLAYERS + 1];
	int n = 0;
	for (int client = 1; client <= MaxClients; client++)
	{
		if (!IsClientInGame(client) || !IsPlayerAlive(client) || TitanSpots_IsMvMRobot(client) || !(GetEntityFlags(client) & FL_ONGROUND))
		{
			continue;
		}
		float at[3];
		GetClientAbsOrigin(client, at);
		if (!TitanSpots_InTrigger(at, TITAN_SPOTS_ROOMS, 0.0))
		{
			list[n++] = client;
		}
	}
	return n == 0 ? -1 : list[GetRandomInt(0, n - 1)];
}

/** A random health or ammo pack's origin; false when the map has none. */
stock bool TitanSpots_RandomPack(float out[3])
{
	static const char packs[][] = {
		"item_healthkit_small", "item_healthkit_medium", "item_healthkit_full",
		"item_ammopack_small", "item_ammopack_medium", "item_ammopack_full",
	};
	int list[64];
	int n = 0;
	for (int c = 0; c < sizeof(packs); c++)
	{
		int ent = -1;
		while ((ent = FindEntityByClassname(ent, packs[c])) != -1 && n < sizeof(list))
		{
			list[n++] = ent;
		}
	}
	if (n == 0)
	{
		return false;
	}
	GetEntPropVector(list[GetRandomInt(0, n - 1)], Prop_Data, "m_vecAbsOrigin", out);
	return true;
}
