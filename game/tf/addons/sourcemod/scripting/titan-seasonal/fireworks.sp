// titan-seasonal: the fireworks of an MvM mission won (titantf/titan#1328,
// victory.sp, and its test command sm_fireworks_test): around the RED team
// only, a full show with an opening and a finale, then light bursts until the
// mission or the map changes (#1524). Here is its life: start, timer, stop, and
// the edict count for its log and the New Year show's. The show itself:
// fireworks_victory.sp.
//
// Since #1540 it is the first fireworks and the New Year's together, from the
// same engine (newyear_volley.sp, newyear_fx.sp). The old shells were flare
// projectiles, each with a trail of hundreds of particles, and one of the old
// bursts looped for some 1180: about 2500 alive in the opening, in nobody's
// budget. Now there is no entity at all: the shells are streaks, the bursts
// stock effects that end by themselves, and every player has a budget
// (NY_BUDGET_VICTORY, less with many players; #1453).
//
// It stops on a round restart, a failed wave, another mission, a new wave or its
// setup (victory.sp) and an unload; it waits while nobody is on RED and while
// the New Year show plays. Its timer never outlives the map.

#define FW_EDICT_CEILING   1800    // sm_fireworks_test starts nothing with more edicts than this in use

int g_iFwUntil;             // unix time the fireworks stop (0 = off)
static Handle s_hFwTimer;

void Fireworks_OnMapStart()
{
	g_iFwUntil = 0;
	s_hFwTimer = null; // TIMER_FLAG_NO_MAPCHANGE ended it
}

/** Edicts in use now, counting the ones freed in the last second (Titan_LockedEdicts). */
int Fireworks_EdictsUsed()
{
	return Titan_GetEntityCount() + Titan_LockedEdicts();
}

/** The most edicts in use that still lets a fireworks test begin. */
int Fireworks_EdictLimit()
{
	int limit = GetMaxEntities() - TITAN_ENTITY_RESERVE;
	return limit < FW_EDICT_CEILING ? limit : FW_EDICT_CEILING;
}

void Fireworks_Run(int until)
{
	g_iFwUntil = until;
	if (s_hFwTimer == null) // one that was stopped just now goes on with this show
	{
		s_hFwTimer = CreateTimer(VOLLEY_TICK, Timer_Fireworks, _, TIMER_REPEAT | TIMER_FLAG_NO_MAPCHANGE);
	}
}

/** Ends the show: nothing new goes up, and what is in the air fades by itself within NY_FX_LIFE_MAX seconds. */
void Fireworks_Stop(const char[] why)
{
	if (g_iFwUntil == 0)
	{
		return;
	}
	Fireworks_LogDone(why);
	g_iFwUntil = 0;
	if (!NYShow_On()) // else the shells are the New Year's
	{
		Volley_Reset();
	}
}

public Action Timer_Fireworks(Handle timer)
{
	if (g_iFwUntil != 0)
	{
		Fireworks_VictoryTick();
	}
	if (g_iFwUntil == 0)
	{
		s_hFwTimer = null;
		return Plugin_Stop;
	}
	return Plugin_Continue;
}
