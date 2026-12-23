// titan-seasonal: the one engine of both firework shows (titantf/titan#1540),
// the New Year's (newyear_show.sp) and the MvM victory's
// (fireworks_victory.sp): the first fireworks and the later ones together.
//   - Shells climb from the ground (all over the map, every other one near RED
//     for a victory) with a whistle and burst at different heights, every other
//     one as the first fireworks did (#1328). They are flares with a trail, as
//     those were (#1768, newyear_flares.sp); a player whose budget has no room
//     for the trail, and a server with no room for the flare, gets a streak.
//   - Bursts go off in front of every player, high and low, left and right,
//     near and far, for as many as the plan (newyear_show_pure.sp) has for
//     them and the shells they see have not given.
// Eight ticks a second, each with its even share of the plan, so there is
// always something in the sky. The limits are newyear_fx.sp's.

#define VOLLEY_TICK       0.125   // 1.0 / NY_TICKS
#define VOLLEY_AIMED      32      // bursts aimed at players per tick, on the whole server
#define VOLLEY_SHELLS     NY_FLARES // shells climbing at once
#define VOLLEY_CLIMB      2600.0  // a shell's highest climb, on maps open up to the top of the world
#define VOLLEY_SEE        6000.0  // a shell goes to players this close
#define VOLLEY_SEE_BURST  3500.0
#define VOLLEY_NEAR       250.0   // no burst closer to the player it is for
#define VOLLEY_WALL       64.0    // and none closer to a wall or the sky

static float s_flShellFrom[VOLLEY_SHELLS][3];
static float s_flShellTop[VOLLEY_SHELLS][3];
static int s_iShellFlight[VOLLEY_SHELLS]; // ticks of its climb; 0 = no shell
static int s_iShellTicks[VOLLEY_SHELLS];  // of those, behind it
static int s_iShellNumber[VOLLEY_SHELLS];
static int s_iShellsUp;                   // launched so far: the next one's number
static int s_iVolleyTick;
static int s_iNextViewer;                 // whose turn it is
static int s_iAims[MAXPLAYERS + 1];       // bursts aimed at each player so far
static int s_iHeavies;                    // rounds of big bursts so far

/** Nothing is climbing and nobody is owed a burst: a show starts or ends, or the map does. */
void Volley_Reset()
{
	for (int i = 0; i < VOLLEY_SHELLS; i++)
	{
		s_iShellFlight[i] = 0;
		Flare_Remove(i);
	}
	for (int client = 0; client <= MAXPLAYERS; client++)
	{
		g_iNYOwed[client] = 0;
	}
}

/** A player the shows are for: in Low Performance Mode they get none of it, effects or sounds (titan/lowperf.inc). */
bool Volley_Watches(int client)
{
	return Seasonal_IsHuman(client) && !g_bLowPerformance[client];
}

/** The kinds of the big bursts by turns: both shows' together. */
static int Volley_Kind(int turn)
{
	static const int kinds[] = { NY_KIND_OLD, NY_KIND_BIG, NY_KIND_OLD, NY_KIND_MID };
	return kinds[turn % sizeof(kinds)];
}

/** An eighth of a second of `show`; false when it may not show anything. */
bool Volley_Tick(NyShow show, NyStage stage)
{
	if (!NYFx_Use(show, stage))
	{
		Volley_Reset();
		return false;
	}
	int tick = s_iVolleyTick++;
	int due = NY_Due(NY_PlanBursts(show, stage), tick);
	for (int client = 1; client <= MaxClients; client++)
	{
		g_iNYOwed[client] = !Volley_Watches(client) ? 0 : NY_Owed(g_iNYOwed[client], due, stage);
	}
	Volley_Climb();
	for (int n = NY_Due(NY_PlanShells(show, stage), tick); n > 0; n--)
	{
		Volley_Shell(show);
	}
	bool heavy = NY_Due(NY_PlanHeavy(show, stage), tick) > 0;
	s_iHeavies += heavy ? 1 : 0;
	int left = VOLLEY_AIMED;
	int first = s_iNextViewer;
	s_iNextViewer = (first + 1) % MaxClients;
	for (int n = 0; n < MaxClients; n++)
	{
		int client = (first + n) % MaxClients + 1;
		if (g_iNYOwed[client] <= 0 || !Volley_Watches(client))
		{
			continue;
		}
		if (left <= 0)
		{
			s_iNextViewer = client - 1; // starts the next tick
			break;
		}
		int kind = heavy ? Volley_Kind(s_iHeavies) : NY_KIND_SPARK;
		while (left > 0 && g_iNYOwed[client] > 0)
		{
			left--;
			int before = g_iNYOwed[client];
			Volley_Aim(client, kind);
			if (g_iNYOwed[client] >= before)
			{
				break; // no spot or no room now: the next tick
			}
			kind = NY_KIND_SPARK;
		}
	}
	NYFx_Count();
	return true;
}

/** Sends a shell up from the open ground, if the map has a spot and the air is not full. */
static void Volley_Shell(NyShow show)
{
	int slot = -1;
	for (int i = 0; i < VOLLEY_SHELLS && slot == -1; i++)
	{
		slot = s_iShellFlight[i] == 0 ? i : -1;
	}
	float ground[3], burstZ;
	if (slot == -1 || !Volley_Spot(show, ground, burstZ))
	{
		return; // an indoor map: the bursts in front of the players only
	}
	int number = s_iShellsUp++;
	float room = burstZ - ground[2];
	float climb = (room > VOLLEY_CLIMB ? VOLLEY_CLIMB : room) * NY_ShellHeight(number);
	s_flShellTop[slot] = ground;
	s_flShellTop[slot][2] += climb;
	s_flShellFrom[slot] = ground;
	if (climb > NY_FLARE_CLIMB)
	{
		s_flShellFrom[slot][2] += climb - NY_FLARE_CLIMB;
		climb = NY_FLARE_CLIMB;
	}
	s_iShellFlight[slot] = NY_Flight(climb);
	s_iShellTicks[slot] = 0;
	s_iShellNumber[slot] = number;
	NYFx_Whistle(ground, VOLLEY_SEE);
	Flare_Launch(slot, s_flShellFrom[slot], climb, s_iShellFlight[slot], VOLLEY_SEE);
	Volley_Streak(slot);
}

/** Where the next shell goes up from: anywhere on the map, for a victory every other one near RED. */
static bool Volley_Spot(NyShow show, float ground[3], float &burstZ)
{
	if (show != NyShow_Victory)
	{
		return Sky_LaunchSpot(ground, burstZ);
	}
	if (s_iShellsUp % 2 == 0 && Sky_LaunchSpot(ground, burstZ))
	{
		return true;
	}
	return Victory_LaunchSpot(ground, burstZ) || Sky_LaunchSpot(ground, burstZ);
}

/** Every shell up climbs on; the ones at their top burst. */
static void Volley_Climb()
{
	for (int i = 0; i < VOLLEY_SHELLS; i++)
	{
		if (s_iShellFlight[i] == 0)
		{
			continue;
		}
		if (s_iShellTicks[i] < s_iShellFlight[i])
		{
			Volley_Streak(i);
			continue;
		}
		s_iShellFlight[i] = 0;
		Flare_Land(i, s_flShellTop[i]); // bursts where the flare is
		NYFx_Burst(s_flShellTop[i], Volley_Kind(s_iShellNumber[i]), VOLLEY_SEE, 0, true);
	}
}

/** The next tick's piece of a shell's climb, for the players who do not have its flare. */
static void Volley_Streak(int slot)
{
	float from[3], to[3];
	from = s_flShellFrom[slot];
	to = from;
	float step = (s_flShellTop[slot][2] - from[2]) / float(s_iShellFlight[slot]);
	from[2] += step * float(s_iShellTicks[slot]++);
	to[2] = from[2] + step;
	NYFx_Streak(from, to, VOLLEY_SEE, VOLLEY_TICK + 0.1, s_iShellNumber[slot], slot);
}

/**
 * A burst in front of `client`, over their aim, as far as the room they are in
 * allows: what is far off is big, what is near is small. Everyone else with a
 * clear view of it sees it too, unless it is for `only` one player.
 */
void Volley_Aim(int client, int kind, int only = 0)
{
	float eye[3], look[3], angles[3], dir[3], pos[3];
	GetClientEyePosition(client, eye);
	GetClientEyeAngles(client, look);
	float low, most;
	Volley_Reach(kind, low, most);
	float reach = 0.0;
	for (int attempt = 0; attempt < 5 && reach < VOLLEY_NEAR; attempt++)
	{
		float up, aside, away;
		NY_Aim(s_iAims[client]++, up, aside, away);
		angles[0] = -up + GetRandomFloat(-4.0, 4.0);
		angles[1] = look[1] + aside + GetRandomFloat(-8.0, 8.0);
		angles[2] = 0.0;
		GetAngleVectors(angles, dir, NULL_VECTOR, NULL_VECTOR);
		reach = low + (most - low) * away;
		Volley_Along(eye, dir, reach + VOLLEY_WALL, pos);
		TR_TraceRayFilter(eye, pos, MASK_SOLID_BRUSHONLY, RayType_EndPoint, NYFx_TraceView);
		if (TR_StartSolid())
		{
			reach = 0.0;
		}
		else if (TR_DidHit())
		{
			TR_GetEndPosition(pos);
			reach = GetVectorDistance(eye, pos) - VOLLEY_WALL;
		}
	}
	if (reach < VOLLEY_NEAR)
	{
		NYFx_NoSpot();
		return;
	}
	if (reach < 500.0)
	{
		kind = NY_KIND_SPARK;
	}
	else if (reach < 900.0 && (kind == NY_KIND_BIG || kind == NY_KIND_OLD))
	{
		kind = NY_KIND_MID;
	}
	Volley_Along(eye, dir, reach, pos);
	NYFx_Burst(pos, kind, VOLLEY_SEE_BURST, only);
}

/** How near and how far a burst of `kind` looks right. */
static void Volley_Reach(int kind, float &low, float &most)
{
	low = kind == NY_KIND_BIG || kind == NY_KIND_OLD ? 900.0 : 500.0;
	most = kind == NY_KIND_BIG || kind == NY_KIND_OLD ? 2400.0 : (kind == NY_KIND_MID ? 1100.0 : 1400.0);
}

static void Volley_Along(const float from[3], const float dir[3], float distance, float to[3])
{
	for (int axis = 0; axis < 3; axis++)
	{
		to[axis] = from[axis] + dir[axis] * distance;
	}
}
