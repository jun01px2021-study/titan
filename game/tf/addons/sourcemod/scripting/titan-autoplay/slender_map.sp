// titan-autoplay: Slender Fortress (#1417), what is on the map now: bosses,
// pages, page spots and the open exit. Shared by every bot. The mode's plugin
// tells about bosses (titan/slender.inc); the rest is found by the names the mode
// and its maps use.

#define SLENDER_PAGES 32
#define SLENDER_SPOTS 64
#define SLENDER_BOSSES 16

int g_iSlenderBoss[SLENDER_BOSSES];
float g_vSlenderBoss[SLENDER_BOSSES][3];
static int s_iBosses;
int g_iSlenderPage[SLENDER_PAGES];       // entity references
float g_vSlenderPage[SLENDER_PAGES][3];
int g_iSlenderPages;
float g_vSlenderSpot[SLENDER_SPOTS][3];  // where pages can be: places a player can reach
int g_iSlenderSpots;
static float s_flBossAt;
static float s_flPageAt;
static float s_flSpotAt;

void Slender_OnMapStart()
{
	s_iBosses = 0;
	g_iSlenderPages = 0;
	g_iSlenderSpots = 0;
	s_flBossAt = -100.0;
	s_flPageAt = -100.0;
	s_flSpotAt = -100.0;
}

void Slender_ReadBosses(float now)
{
	if (now - s_flBossAt >= 0.2 || now < s_flBossAt)
	{
		s_flBossAt = now;
		s_iBosses = 0;
		int most = SF2_GetMaxBossCount();
		for (int i = 0; i < most && s_iBosses < SLENDER_BOSSES; i++)
		{
			int entity = SF2_BossIndexToEntIndex(i);
			if (entity > MaxClients && IsValidEntity(entity))
			{
				g_iSlenderBoss[s_iBosses] = EntIndexToEntRef(entity);
				GetEntPropVector(entity, Prop_Data, "m_vecAbsOrigin", g_vSlenderBoss[s_iBosses]);
				s_iBosses++;
			}
		}
	}
}

/** Distance from a place to the nearest boss, its number in `which`. */
float Slender_BossDist(const float from[3], int &which)
{
	float best = 1000000.0;
	which = -1;
	for (int i = 0; i < s_iBosses; i++)
	{
		float dist = GetVectorDistance(from, g_vSlenderBoss[i]);
		if (dist < best)
		{
			best = dist;
			which = i;
		}
	}
	return best;
}

/** An exit that is open: the mode's own trigger, or the trigger older maps name for it. */
bool Slender_Exit(const float origin[3], float door[3])
{
	static const char kinds[][] = { "sf2_trigger_escape", "trigger_multiple" };
	float best = 1000000.0, at[3], mins[3], maxs[3];
	char name[32];
	for (int k = 0; k < sizeof(kinds); k++)
	{
		int entity = -1;
		while ((entity = FindEntityByClassname(entity, kinds[k])) != -1)
		{
			if (GetEntProp(entity, Prop_Data, "m_bDisabled") != 0)
			{
				continue;
			}
			if (k == 1)
			{
				GetEntPropString(entity, Prop_Data, "m_iName", name, sizeof(name));
				if (StrContains(name, "sf2_escape_trigger", false) != 0)
				{
					continue;
				}
			}
			GetEntPropVector(entity, Prop_Data, "m_vecAbsOrigin", at);
			// The middle of the trigger: an older map's trigger can have its origin elsewhere.
			if (HasEntProp(entity, Prop_Send, "m_vecMaxs"))
			{
				GetEntPropVector(entity, Prop_Send, "m_vecMins", mins);
				GetEntPropVector(entity, Prop_Send, "m_vecMaxs", maxs);
				for (int i = 0; i < 3; i++)
				{
					at[i] += (mins[i] + maxs[i]) * 0.5;
				}
			}
			float dist = GetVectorDistance(origin, at);
			if (dist < best)
			{
				best = dist;
				door = at;
			}
		}
	}
	return best < 1000000.0;
}

void Slender_ReadPages(float now)
{
	if (now - s_flPageAt < 1.0 && now >= s_flPageAt)
	{
		return;
	}
	s_flPageAt = now;
	g_iSlenderPages = 0;
	char name[16];
	int entity = -1;
	while (g_iSlenderPages < SLENDER_PAGES && (entity = FindEntityByClassname(entity, "prop_dynamic*")) != -1)
	{
		GetEntPropString(entity, Prop_Data, "m_iName", name, sizeof(name));
		if (strncmp(name, "sf2_page_", 9, false) == 0 && IsCharNumeric(name[9]))
		{
			g_iSlenderPage[g_iSlenderPages] = EntIndexToEntRef(entity);
			GetEntPropVector(entity, Prop_Data, "m_vecAbsOrigin", g_vSlenderPage[g_iSlenderPages]);
			g_iSlenderPages++;
		}
	}
}

/** Page spots do not move, so one good read is enough for the map. */
void Slender_ReadSpots(float now)
{
	if (g_iSlenderSpots > 0 || (now - s_flSpotAt < 15.0 && now >= s_flSpotAt))
	{
		return;
	}
	s_flSpotAt = now;
	static const char kinds[][] = { "sf2_info_page_spawn", "info_target" };
	char name[32];
	for (int k = 0; k < sizeof(kinds); k++)
	{
		int entity = -1;
		while (g_iSlenderSpots < SLENDER_SPOTS && (entity = FindEntityByClassname(entity, kinds[k])) != -1)
		{
			if (k == 1)
			{
				GetEntPropString(entity, Prop_Data, "m_iName", name, sizeof(name));
				if (StrContains(name, "sf2_page_spawnpoint", false) != 0)
				{
					continue;
				}
			}
			GetEntPropVector(entity, Prop_Data, "m_vecAbsOrigin", g_vSlenderSpot[g_iSlenderSpots]);
			g_iSlenderSpots++;
		}
	}
}
