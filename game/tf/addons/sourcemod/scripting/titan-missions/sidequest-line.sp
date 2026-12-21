// titan-missions: "hold the line" (#1085, Renown's second batch). A line is
// marked across a walkway of the nav route from the enemy's side to the quest
// team's side (SideQuestZone_FindRoute; MvM: from the robots' spawn to the
// hatch), at the route's narrowest point between SQ_LINE_FROM and SQ_LINE_TO
// of the way, never in a spawn room or on the map's own objectives. Every
// enemy that walks over it alive is one crossing (MvM: robots and tanks too);
// when the allowed crossings are used up the quest fails.
// PvP race (#1274): the line is gold and both teams attack it. Each player
// who walks over it into the other team's half scores once a life for the
// team; the first team to g_flSqGoal crossings wins (sidequest-duel.sp).

#define SQ_LINE_FROM 0.3    // part of the route (from the enemy's end) the line may sit on
#define SQ_LINE_TO 0.75
#define SQ_LINE_REACH 640.0 // half a line at most: to a wall or this far
#define SQ_LINE_MARGIN 32.0 // just past an end still counts
#define SQ_LINE_HEIGHT 160.0
#define SQ_LINE_JUMP 1600.0 // a longer move between two ticks is a teleport, not a walk
#define SQ_LINE_TANKS 8

float g_flSqLineMid[3];
float g_flSqLineAcross[3]; // flat, from the enemy's side to the quest team's side
float g_flSqLineAlong[3];  // flat, along the line
float g_flSqLineLeft;      // reach along +g_flSqLineAlong
float g_flSqLineRight;     // reach along -g_flSqLineAlong
int g_iSqLineCrossed;
int g_iSqLineAllowed;
float g_flSqLineFlashUntil;
bool g_bSqLineSeen[MAXPLAYERS + 1];
float g_flSqLineLast[MAXPLAYERS + 1][3];
int g_iSqLineTanks[SQ_LINE_TANKS];
float g_flSqLineTankLast[SQ_LINE_TANKS][3];
bool g_bSqLineScored[MAXPLAYERS + 1]; // race: crossed this life already

static bool SideQuestLine_RobotRoute(float from[3], float to[3])
{
	int hatch = FindEntityByClassname(-1, "func_capturezone");
	if (hatch == -1)
	{
		return false;
	}
	TitanSpots_EntCenter(hatch, to);
	int picks[64];
	int count = 0;
	int ent = -1;
	int enemy = SideQuest_Enemy(g_iSqTeam);
	while ((ent = FindEntityByClassname(ent, "info_player_teamspawn")) != -1 && count < sizeof(picks))
	{
		if (GetEntProp(ent, Prop_Send, "m_iTeamNum") == enemy && !TitanSpots_IsDisabled(ent))
		{
			picks[count++] = ent;
		}
	}
	if (count == 0)
	{
		return false;
	}
	GetEntPropVector(picks[GetRandomInt(0, count - 1)], Prop_Data, "m_vecAbsOrigin", from);
	return true;
}

/** How far the walkway reaches from `from` along `along` times `sign` (a wall, or SQ_LINE_REACH). */
static float SideQuestLine_Reach(const float from[3], const float along[3], float sign)
{
	float end[3];
	for (int axis = 0; axis < 3; axis++)
	{
		end[axis] = from[axis] + along[axis] * sign * SQ_LINE_REACH;
	}
	TR_TraceRayFilter(from, end, MASK_PLAYERSOLID_BRUSHONLY, RayType_EndPoint, TitanSpots_TraceWorld);
	if (!TR_DidHit())
	{
		return SQ_LINE_REACH;
	}
	float hit[3];
	TR_GetEndPosition(hit);
	return GetVectorDistance(from, hit);
}

static bool SideQuestLine_NearObjective(const float pos[3])
{
	for (int i = 0; i < g_iTitanSpotsObjectiveCount; i++)
	{
		if (GetVectorDistance(pos, g_flTitanSpotsObjectives[i]) < 384.0)
		{
			return true;
		}
	}
	return false;
}

/** The narrowest waypoint of the built path (g_flSqPath, enemy's end first) in the allowed part. */
static bool SideQuestLine_Choke()
{
	TitanSpots_ReadMap();
	int best = -1;
	float bestWidth = 0.0;
	float walked = 0.0;
	for (int i = 1; i < g_iSqPathCount - 1; i++)
	{
		walked += GetVectorDistance(g_flSqPath[i - 1], g_flSqPath[i]);
		float part = walked / g_flSqPathLength;
		if (part < SQ_LINE_FROM || part > SQ_LINE_TO || TitanSpots_InTrigger(g_flSqPath[i], TITAN_SPOTS_ROOMS, 96.0)
			|| SideQuestLine_NearObjective(g_flSqPath[i]))
		{
			continue;
		}
		float across[3];
		MakeVectorFromPoints(g_flSqPath[i - 1], g_flSqPath[i + 1], across);
		across[2] = 0.0;
		if (GetVectorLength(across) < 1.0)
		{
			continue;
		}
		NormalizeVector(across, across);
		float along[3];
		along[0] = -across[1];
		along[1] = across[0];
		float at[3];
		at = g_flSqPath[i];
		at[2] += 40.0;
		float left = SideQuestLine_Reach(at, along, 1.0);
		float right = SideQuestLine_Reach(at, along, -1.0);
		if (best != -1 && left + right >= bestWidth)
		{
			continue;
		}
		best = i;
		bestWidth = left + right;
		g_flSqLineMid = g_flSqPath[i];
		g_flSqLineAcross = across;
		g_flSqLineAlong = along;
		g_flSqLineLeft = left;
		g_flSqLineRight = right;
	}
	return best != -1;
}

/** Places the line. False when the map has no route for it. */
bool SideQuestLine_Setup()
{
	float from[3];
	float to[3];
	bool route = QL_IsMvM() && SideQuestLine_RobotRoute(from, to);
	if (!route)
	{
		// FindRoute gives the quest team's end first; the line is walked from the enemy's end.
		route = SideQuestZone_FindRoute(to, from, 1200.0);
	}
	bool placed = route && SideQuestEscort_BuildPath(from, to, SideQuest_Enemy(g_iSqTeam)) && SideQuestLine_Choke();
	SideQuestEscort_Reset();
	if (!placed)
	{
		return false;
	}
	SideQuestZone_Set(g_flSqLineMid);
	g_iSqLineCrossed = 0;
	g_iSqLineAllowed = SideQuest_LineAllowed(g_cvSqLineCrossings.IntValue, QL_IsMvM());
	g_flSqLineFlashUntil = 0.0;
	for (int client = 1; client <= MaxClients; client++)
	{
		g_bSqLineSeen[client] = false;
		g_bSqLineScored[client] = false;
	}
	for (int slot = 0; slot < SQ_LINE_TANKS; slot++)
	{
		g_iSqLineTanks[slot] = INVALID_ENT_REFERENCE;
	}
	return true;
}

/** True when a move from `last` to `now` walks over the line from the enemy's side (`sign` -1: from the quest team's side). */
static bool SideQuestLine_Over(const float last[3], const float now[3], float sign = 1.0)
{
	if (GetVectorDistance(last, now) > SQ_LINE_JUMP
		|| FloatAbs(last[2] - g_flSqLineMid[2]) > SQ_LINE_HEIGHT || FloatAbs(now[2] - g_flSqLineMid[2]) > SQ_LINE_HEIGHT)
	{
		return false;
	}
	float a[3];
	float b[3];
	SubtractVectors(last, g_flSqLineMid, a);
	SubtractVectors(now, g_flSqLineMid, b);
	a[2] = 0.0;
	b[2] = 0.0;
	return SideQuest_LineCrossed(GetVectorDotProduct(a, g_flSqLineAcross) * sign, GetVectorDotProduct(b, g_flSqLineAcross) * sign,
		GetVectorDotProduct(a, g_flSqLineAlong), GetVectorDotProduct(b, g_flSqLineAlong),
		g_flSqLineLeft + SQ_LINE_MARGIN, g_flSqLineRight + SQ_LINE_MARGIN);
}

/** Tanks (MvM): each kept by its entity reference between ticks. */
static int SideQuestLine_Tanks()
{
	int crossed = 0;
	int ent = -1;
	while ((ent = FindEntityByClassname(ent, "tank_boss")) != -1)
	{
		int ref = EntIndexToEntRef(ent);
		int slot = -1;
		int free = -1;
		for (int s = 0; s < SQ_LINE_TANKS; s++)
		{
			if (g_iSqLineTanks[s] == ref)
			{
				slot = s;
			}
			else if (free == -1 && EntRefToEntIndex(g_iSqLineTanks[s]) == INVALID_ENT_REFERENCE)
			{
				free = s;
			}
		}
		float pos[3];
		GetEntPropVector(ent, Prop_Data, "m_vecAbsOrigin", pos);
		if (slot == -1)
		{
			if (free != -1)
			{
				g_iSqLineTanks[free] = ref;
				g_flSqLineTankLast[free] = pos;
			}
			continue;
		}
		if (SideQuestLine_Over(g_flSqLineTankLast[slot], pos))
		{
			crossed++;
		}
		g_flSqLineTankLast[slot] = pos;
	}
	return crossed;
}

/** One tick: counts new crossings and marks the quest team's guards near the line. */
void SideQuestLine_Tick()
{
	if (SideQuestDuel_Active())
	{
		SideQuestLine_RaceTick();
		return;
	}
	int enemy = SideQuest_Enemy(g_iSqTeam);
	int crossed = 0;
	for (int client = 1; client <= MaxClients; client++)
	{
		if (!IsClientInGame(client) || g_bSqBot[client] || !IsPlayerAlive(client))
		{
			g_bSqLineSeen[client] = false;
			continue;
		}
		float pos[3];
		GetClientAbsOrigin(client, pos);
		int team = GetClientTeam(client);
		if (team == g_iSqTeam)
		{
			if (QL_IsHuman(client) && GetVectorDistance(pos, g_flSqLineMid) <= SQ_NEAR)
			{
				g_bSqContributor[client] = true;
			}
			continue;
		}
		if (team != enemy)
		{
			continue;
		}
		if (g_bSqLineSeen[client] && SideQuestLine_Over(g_flSqLineLast[client], pos))
		{
			crossed++;
		}
		g_bSqLineSeen[client] = true;
		g_flSqLineLast[client] = pos;
	}
	crossed += SideQuestLine_Tanks();
	if (crossed > 0)
	{
		g_iSqLineCrossed += crossed;
		g_flSqLineFlashUntil = GetGameTime() + 1.5;
	}
	SideQuestLine_Draw();
}

/** Race: RED and BLU players over the line into the other half score once a life for their team. */
static void SideQuestLine_RaceTick()
{
	for (int client = 1; client <= MaxClients; client++)
	{
		if (!IsClientInGame(client) || g_bSqBot[client] || !IsPlayerAlive(client))
		{
			g_bSqLineSeen[client] = false;
			g_bSqLineScored[client] = false;
			continue;
		}
		int team = GetClientTeam(client);
		if (team != SQ_TEAM_RED && team != SQ_TEAM_BLU)
		{
			continue;
		}
		float pos[3];
		GetClientAbsOrigin(client, pos);
		if (QL_IsHuman(client) && GetVectorDistance(pos, g_flSqLineMid) <= SQ_NEAR)
		{
			g_bSqContributor[client] = true;
		}
		// The line is walked from g_iSqTeam's enemy's side: that team crosses with +1.
		float sign = team == g_iSqTeam ? -1.0 : 1.0;
		if (g_bSqLineSeen[client] && !g_bSqLineScored[client] && SideQuestLine_Over(g_flSqLineLast[client], pos, sign)
			&& g_flSqRaceScore[team] < g_flSqGoal)
		{
			g_bSqLineScored[client] = true;
			g_flSqRaceScore[team] += 1.0;
			g_flSqLineFlashUntil = GetGameTime() + 1.5;
		}
		g_bSqLineSeen[client] = true;
		g_flSqLineLast[client] = pos;
	}
	SideQuestLine_Draw();
}

/** Two beams across the walkway (floor and waist high), in the team colour (a race: gold), white just after a crossing. */
void SideQuestLine_Draw()
{
	int color[4] = { 255, 255, 255, 255 };
	if (GetGameTime() >= g_flSqLineFlashUntil)
	{
		if (g_bSqRace)
		{
			color[1] = 215;
			color[2] = 0;
		}
		else if (g_iSqTeam == view_as<int>(TFTeam_Red))
		{
			color[1] = 64;
			color[2] = 64;
		}
		else
		{
			color[0] = 80;
			color[1] = 160;
		}
	}
	for (int beam = 0; beam < 2; beam++)
	{
		float a[3];
		float b[3];
		for (int axis = 0; axis < 3; axis++)
		{
			a[axis] = g_flSqLineMid[axis] + g_flSqLineAlong[axis] * g_flSqLineLeft;
			b[axis] = g_flSqLineMid[axis] - g_flSqLineAlong[axis] * g_flSqLineRight;
		}
		a[2] += beam == 0 ? 8.0 : 56.0;
		b[2] += beam == 0 ? 8.0 : 56.0;
		TE_SetupBeamPoints(a, b, g_iSqBeam, g_iSqHalo, 0, 15, SQ_TICK * 2.0 + 0.1, 6.0, 6.0, 0, 0.0, color, 0);
		TE_SendToAll();
	}
}
