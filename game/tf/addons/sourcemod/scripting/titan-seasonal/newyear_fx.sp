// titan-seasonal: how the New Year show (newyear_show.sp, titantf/titan#1540)
// puts an effect on the players' screens, and the limits it keeps.
//
// No entities and no edicts: every burst is a stock particle sent as a temp
// entity (TFParticleEffect) to the players who can see it, and a shell's climb
// is a beam sent the same way. A temp entity cannot be taken back, so every
// effect is one that ends by itself within NY_FX_LIFE_MAX seconds
// (newyear_pure.sp), and nothing is left to clean up after a map change, an
// unload or `titan_newyear 0` but the show's timers.
//
// Client safety (#1453): what counts is what one player's game has to draw.
// Each player has a budget of particles alive at once (NY_Budget: fewer with
// many players and robots, fewest on MvM, fewer again in the snow or during a
// victory show), booked for every effect they are sent; one that does not fit
// is not sent to them. `titan_newyear_intensity` scales it, 0 = none. Sounds
// stay few and soft, under voice and the announcer. The closing log line gives
// the effects launched and skipped, the most alive and the edicts before and
// after.

#define NYFX_SLOTS        128     // effects one player can have alive
#define NYFX_ALIVE        256     // effects counted on the whole server
#define NYFX_SOUND_GAP    1.5     // seconds between two bangs for one player
#define NYFX_BEAM         "materials/sprites/laserbeam.vmt"

static ConVar s_cvIntensity;
static int s_iBeam;
static int s_iFxIndex[NY_FX];

// Every player's budget, as the effects they have been sent; and the server's.
static float s_flEnds[MAXPLAYERS + 1][NYFX_SLOTS];
static int s_iWeights[MAXPLAYERS + 1][NYFX_SLOTS];
static float s_flNextSound[MAXPLAYERS + 1];
static float s_flAlive[NYFX_ALIVE];

// The numbers of the closing log line.
static int s_iLaunched;
static int s_iConfetti;               // of those, confetti
static int s_iSkippedFull;            // no room in anybody's budget
static int s_iSkippedSpot;            // no clear spot, or nobody to see it
static int s_iMostAlive;
static int s_iMostForOne;
static int s_iMostParticles;
static int s_iEdictsBefore;

static const int g_iNYBeamColors[][4] =
{
	{ 255, 215, 0, 200 },
	{ 255, 80, 80, 200 },
	{ 90, 160, 255, 200 },
	{ 90, 255, 140, 200 },
	{ 230, 110, 255, 200 }
};

void NYFx_Init()
{
	s_cvIntensity = CreateConVar("titan_newyear_intensity", "1.0", "How much of the New Year fireworks and confetti each player is sent (1 = normal, 0 = countdown only)", _, true, 0.0, true, 2.0); // NY_MAX_INTENSITY
}

void NYFx_OnMapStart()
{
	for (int client = 0; client <= MAXPLAYERS; client++)
	{
		s_flNextSound[client] = 0.0;
		for (int i = 0; i < NYFX_SLOTS; i++)
		{
			s_flEnds[client][i] = 0.0; // game time starts over with the map
		}
	}
	for (int i = 0; i < NYFX_ALIVE; i++)
	{
		s_flAlive[i] = 0.0;
	}
	char name[64];
	for (int fx = 0; fx < NY_FX; fx++)
	{
		NY_FxName(fx, name, sizeof(name));
		s_iFxIndex[fx] = Titan_PrecacheParticle(name);
	}
	s_iBeam = PrecacheModel(NYFX_BEAM);
}

/** The log's numbers start over; the edicts "before" are the ones in use now. */
void NYFx_ResetNumbers()
{
	s_iLaunched = 0;
	s_iConfetti = 0;
	s_iSkippedFull = 0;
	s_iSkippedSpot = 0;
	s_iMostAlive = 0;
	s_iMostForOne = 0;
	s_iMostParticles = 0;
	s_iEdictsBefore = Fireworks_EdictsUsed();
}

/** An effect left out because the map has no clear spot for it. */
void NYFx_NoSpot()
{
	s_iSkippedSpot++;
}

/** What one player may have alive now, in particles. */
int NYFx_Budget()
{
	int humans = 0;
	int bots = 0;
	for (int client = 1; client <= MaxClients; client++)
	{
		if (!IsClientInGame(client))
		{
			continue;
		}
		if (!IsFakeClient(client))
		{
			humans++;
		}
		else if (IsPlayerAlive(client))
		{
			bots++;
		}
	}
	return NY_Budget(humans, bots, Seasonal_IsMvM(), Snow_Falling() || Fireworks_Running(), s_cvIntensity.FloatValue);
}

/**
 * What blocks the view: the world, props and doors; never a player or the
 * "no entry" sheet in a spawn door, where the confetti comes from.
 */
public bool NYFx_TraceView(int entity, int mask, any data)
{
	if (entity == 0)
	{
		return true;
	}
	if (entity <= MaxClients)
	{
		return false;
	}
	char classname[32];
	return !GetEntityClassname(entity, classname, sizeof(classname)) || !StrEqual(classname, "func_respawnroomvisualizer");
}

/** A shell's climb: a thin beam for `life` seconds, for the players who will see it burst. */
void NYFx_Streak(const float ground[3], const float top[3], float range, float life)
{
	int clients[MAXPLAYERS + 1], full;
	int count = NYFx_Seeing(top, range, 0, NYFx_Budget(), 0, clients, full);
	if (count > 0 && s_iBeam > 0)
	{
		TE_SetupBeamPoints(ground, top, s_iBeam, 0, 0, 0, life, 5.0, 2.0, 0, 0.0, g_iNYBeamColors[GetRandomInt(0, sizeof(g_iNYBeamColors) - 1)], 0);
		TE_Send(clients, count);
	}
}

/**
 * Sends one effect of `kind` with at most `room` particles (a small one when
 * none of the kind fits) to the players who can see `pos` and have room for
 * it in their `budget`; with `only`, to that player alone.
 */
void NYFx_Launch(const float pos[3], int kind, int room, int budget, float range, int only = 0)
{
	int roll = GetRandomInt(0, 1000);
	int fx = NY_PickFx(kind, room, roll);
	if (fx == -1)
	{
		fx = NY_PickFx(kind == NY_KIND_CONFETTI ? NY_KIND_RAIN : NY_KIND_SPARK, room, roll);
	}
	if (fx == -1)
	{
		s_iSkippedFull++;
		return;
	}
	int clients[MAXPLAYERS + 1], full;
	int weight = NY_FxWeight(fx);
	int count = NYFx_Seeing(pos, range, weight, budget, only, clients, full);
	if (count == 0 || s_iFxIndex[fx] == INVALID_STRING_INDEX)
	{
		if (full > 0)
		{
			s_iSkippedFull++;
		}
		else
		{
			s_iSkippedSpot++;
		}
		return;
	}
	float zero[3];
	TE_Start("TFParticleEffect");
	TE_WriteFloat("m_vecOrigin[0]", pos[0]);
	TE_WriteFloat("m_vecOrigin[1]", pos[1]);
	TE_WriteFloat("m_vecOrigin[2]", pos[2]);
	TE_WriteFloat("m_vecStart[0]", pos[0]);
	TE_WriteFloat("m_vecStart[1]", pos[1]);
	TE_WriteFloat("m_vecStart[2]", pos[2]);
	TE_WriteVector("m_vecAngles", zero);
	TE_WriteNum("m_iParticleSystemIndex", s_iFxIndex[fx]);
	TE_WriteNum("entindex", ZBLOOD_NO_ENTITY); // at a spot in the world
	TE_WriteNum("m_iAttachType", 2); // PATTACH_CUSTOMORIGIN
	TE_WriteNum("m_iAttachmentPointIndex", 0);
	TE_WriteNum("m_bResetParticles", 0);
	TE_WriteNum("m_bCustomColors", 0);
	TE_WriteNum("m_bControlPoint1", 0);
	TE_Send(clients, count);
	NYFx_Book(fx, clients, count, budget);
	int sent = NY_FxKind(fx);
	if (sent == NY_KIND_BIG || sent == NY_KIND_MID)
	{
		NYFx_Bang(pos, clients, count);
	}
}

/** The players within `range` with a clear view of `pos` and room for `weight` more particles; `full` counts the ones without room. */
static int NYFx_Seeing(const float pos[3], float range, int weight, int budget, int only, int[] clients, int &full)
{
	int count = 0;
	full = 0;
	for (int client = 1; client <= MaxClients; client++)
	{
		if ((only != 0 && client != only) || !Seasonal_IsHuman(client) || g_bLowPerformance[client])
		{
			continue;
		}
		float eye[3];
		GetClientEyePosition(client, eye);
		if (GetVectorDistance(eye, pos) > range)
		{
			continue;
		}
		if (NYFx_LoadOf(client) + weight > budget)
		{
			full++;
			continue;
		}
		TR_TraceRayFilter(eye, pos, MASK_SOLID_BRUSHONLY, RayType_EndPoint, NYFx_TraceView);
		if (!TR_DidHit())
		{
			clients[count++] = client;
		}
	}
	return count;
}

/** Particles of the show this player has alive now. */
int NYFx_LoadOf(int client)
{
	return NY_Load(s_flEnds[client], s_iWeights[client], NYFX_SLOTS, GetGameTime());
}

/** Books a sent effect in every receiver's budget and in the log's numbers. */
static void NYFx_Book(int fx, const int[] clients, int count, int budget)
{
	float now = GetGameTime();
	float life = NY_FxLife(fx);
	for (int i = 0; i < count; i++)
	{
		int client = clients[i];
		NY_Take(s_flEnds[client], s_iWeights[client], NYFX_SLOTS, now, NY_FxWeight(fx), life, budget);
		int effects = NY_Alive(s_flEnds[client], NYFX_SLOTS, now);
		int particles = NYFx_LoadOf(client);
		s_iMostForOne = effects > s_iMostForOne ? effects : s_iMostForOne;
		s_iMostParticles = particles > s_iMostParticles ? particles : s_iMostParticles;
	}
	s_iLaunched++;
	if (NY_FxKind(fx) >= NY_KIND_CONFETTI)
	{
		s_iConfetti++;
	}
	for (int i = 0; i < NYFX_ALIVE; i++)
	{
		if (s_flAlive[i] <= now)
		{
			s_flAlive[i] = now + life;
			break;
		}
	}
	int alive = NY_Alive(s_flAlive, NYFX_ALIVE, now);
	s_iMostAlive = alive > s_iMostAlive ? alive : s_iMostAlive;
}

/** A soft bang where it burst, for the ones among `clients` who have not heard one just now. */
static void NYFx_Bang(const float pos[3], const int[] clients, int count)
{
	int hear[MAXPLAYERS + 1];
	int listeners = 0;
	float now = GetGameTime();
	for (int i = 0; i < count; i++)
	{
		if (s_flNextSound[clients[i]] <= now)
		{
			s_flNextSound[clients[i]] = now + NYFX_SOUND_GAP;
			hear[listeners++] = clients[i];
		}
	}
	if (listeners > 0)
	{
		EmitSound(hear, listeners, FW_SOUND_BURST, SOUND_FROM_WORLD, SNDCHAN_AUTO, SNDLEVEL_SCREAMING, SND_NOFLAGS, 0.3, GetRandomInt(85, 115), _, pos);
	}
}

/** The closing log line, `why` first ("done UTC+8", "stopped: map change"). */
void NYFx_Report(const char[] why)
{
	char map[PLATFORM_MAX_PATH];
	GetCurrentMap(map, sizeof(map));
	LogMessage("New Year show: %s on %s: %d effects launched (%d of them confetti), %d skipped (%d over the players' budgets, %d without a clear spot or view), highest alive at once %d on the server and %d for one player (about %d particles, budget now %d), edicts %d before and %d after (limit %d)",
		why, map, s_iLaunched, s_iConfetti, s_iSkippedFull + s_iSkippedSpot, s_iSkippedFull, s_iSkippedSpot,
		s_iMostAlive, s_iMostForOne, s_iMostParticles, NYFx_Budget(), s_iEdictsBefore, Fireworks_EdictsUsed(), Fireworks_EdictLimit());
}
