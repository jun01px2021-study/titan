// titan-missions: "reach the extraction point" (#1084), from Renown's
// SQ_KIND_EXTRACT (renown/sidequest/kinds.inc, zones.inc). A marked spot opens
// a trip away from the quest team (Renown's SqFindTripSpot); every living
// human of the team must stand in it at the same time before the clock runs
// out. The marker is shown to both teams, so on PvP the enemy can camp it.

#define SQ_EXTRACT_TRIP 1100.0 // the walk Renown aims for (RENOWN_EXTRACTION_TRIP)
#define SQ_EXTRACT_SAMPLES 10  // checked spots compared (RENOWN_EXTRACTION_SAMPLES)

/** The nearest living human of the quest team, -1.0 when none lives. */
static float SideQuestExtract_Nearest(const float spot[3])
{
	float nearest = -1.0;
	for (int client = 1; client <= MaxClients; client++)
	{
		if (!QL_IsHuman(client) || GetClientTeam(client) != g_iSqTeam || !IsPlayerAlive(client) || TitanAfk_Is(client))
		{
			continue;
		}
		float pos[3];
		GetClientAbsOrigin(client, pos);
		float distance = GetVectorDistance(pos, spot);
		if (nearest < 0.0 || distance < nearest)
		{
			nearest = distance;
		}
	}
	return nearest;
}

/**
 * Renown's SqFindTripSpot: of up to SQ_EXTRACT_SAMPLES checked spots (never a
 * spawn room or an objective), the one whose nearest teammate is closest to
 * SQ_EXTRACT_TRIP away. Any free spot when the map gives no candidates.
 */
bool SideQuestExtract_FindTrip(float spot[3])
{
	TitanSpotOptions opt;
	opt.Init();
	opt.count = SQ_EXTRACT_SAMPLES;
	opt.side = TitanSpotSide_Any;
	opt.minSpacing = 256.0;
	opt.remember = false;
	float spots[SQ_EXTRACT_SAMPLES][3];
	TitanSpotSource sources[SQ_EXTRACT_SAMPLES];
	int found = TitanSpots_Find(spots, sources, opt);
	int best = -1;
	float bestScore = 0.0;
	for (int i = 0; i < found; i++)
	{
		float nearest = SideQuestExtract_Nearest(spots[i]);
		float score = nearest < 0.0 ? 0.0 : FloatAbs(nearest - SQ_EXTRACT_TRIP);
		if (best == -1 || score < bestScore)
		{
			best = i;
			bestScore = score;
		}
	}
	if (best == -1)
	{
		return SideQuestZone_Find(spot, 0);
	}
	spot[0] = spots[best][0];
	spot[1] = spots[best][1];
	spot[2] = spots[best][2];
	return true;
}

static bool SideQuestExtract_Inside(int client)
{
	float pos[3];
	GetClientAbsOrigin(client, pos);
	float dz = pos[2] - g_flSqZone[2];
	if (dz < -SQ_ZONE_HEIGHT || dz > SQ_ZONE_HEIGHT)
	{
		return false;
	}
	pos[2] = g_flSqZone[2];
	return GetVectorDistance(pos, g_flSqZone) <= SQ_ZONE_RADIUS;
}

/**
 * Living humans of the quest team (`alive`) and how many of them stand in
 * the zone (`inside`; they become contributors). The dead and the
 * AFK (#1957) do not block it.
 */
void SideQuestExtract_Count(int &inside, int &alive)
{
	inside = 0;
	alive = 0;
	for (int client = 1; client <= MaxClients; client++)
	{
		if (!QL_IsHuman(client) || GetClientTeam(client) != g_iSqTeam || !IsPlayerAlive(client) || TitanAfk_Is(client))
		{
			continue;
		}
		alive++;
		if (SideQuestExtract_Inside(client))
		{
			inside++;
			g_bSqContributor[client] = true;
		}
	}
}
