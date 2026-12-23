// titan-seasonal: the New Year show (titantf/titan#1540), played by newyear.sp:
//   - in the last ten seconds small sparks around every player, growing with
//     the count;
//   - at nought an opening volley, a steady middle and a finale
//     (NY_ShowSeconds: longest in UTC+8, then the other big time zones):
//     shells from the open ground all over the map, bursts low and high in
//     front of every player, confetti around the players, out of the spawn
//     doors, over the objectives and on a kill;
//   - between the midnights of 31 December and 1 January a light burst now and
//     then.
//
// What a player is sent, and how much of it, is newyear_fx.sp's: no entities,
// only effects that end by themselves, from a budget for each player.

#define NYS_TICK          0.5
#define NYS_TICK_BURSTS   8       // bursts aimed at players per tick
#define NYS_SHELLS        4       // shells on their way up at once
#define NYS_PLACES        32      // spawn doors and objectives with confetti
#define NYS_SEE           5000.0  // a shell's burst goes to players this close, with a clear view of it
#define NYS_SEE_BURST     3500.0
#define NYS_SEE_CONFETTI  2500.0
#define NYS_SEE_KILL      1500.0
#define NYS_NEAR          350.0   // no burst closer to the player it is for
#define NYS_FAR           2400.0

static Handle s_hShowTimer;
static Handle s_hReportTimer;
static int s_iShowAt;                 // midnight of the running show (unix)
static int s_iShowLength;             // its seconds; 0 = no show
static int s_iNextViewer;             // whose turn it is
static float s_flNextRain;
static float s_flNextKill;
static float s_flPlaces[NYS_PLACES][3];
static int s_iPlaces;
static int s_iPlace;                  // the next one to get confetti
static float s_flShells[NYS_SHELLS][3]; // where the shells going up will burst
static int s_iShells;
static bool s_bCounting;              // a countdown or show the log has not closed yet
static char s_sWhy[64];

void NYShow_Init()
{
	NYFx_Init();
	HookEvent("player_death", Event_NYShowDeath);
}

void NYShow_OnMapStart()
{
	s_hShowTimer = null; // TIMER_FLAG_NO_MAPCHANGE ended them
	s_hReportTimer = null;
	s_iShowLength = 0;
	s_iShells = 0;
	s_bCounting = false;
	s_flNextRain = 0.0;
	s_flNextKill = 0.0;
	NYFx_OnMapStart();
}

/** The numbers start over; the edicts "before" are the ones in use now. */
void NYShow_Begin()
{
	NYShow_Finish("a new countdown began", true);
	s_bCounting = true;
	NYFx_ResetNumbers();
}

/** The last ten seconds: sparks around every player, more of them as `left` runs out. */
void NYShow_Count(int left)
{
	int budget = NYFx_Budget();
	int bursts = NY_CountBursts(left);
	if (budget <= 0)
	{
		return;
	}
	for (int client = 1; client <= MaxClients; client++)
	{
		if (!Seasonal_IsHuman(client))
		{
			continue;
		}
		for (int i = 0; i < bursts; i++)
		{
			NYShow_BurstFor(client, NY_KIND_SPARK, budget, client);
		}
	}
}

/** The show for the midnight at unix time `at`, from wherever in it the clock stands. */
void NYShow_Start(int at, int length)
{
	if (!s_bCounting)
	{
		NYShow_Begin(); // a map change or a reload after midnight
	}
	s_iShowAt = at;
	s_iShowLength = length;
	s_iShells = 0;
	s_flNextRain = 0.0;
	NYShow_FindPlaces();
	if (s_hShowTimer == null)
	{
		s_hShowTimer = CreateTimer(NYS_TICK, Timer_NYShow, _, TIMER_REPEAT | TIMER_FLAG_NO_MAPCHANGE);
	}
	NYShow_Tick(); // the opening volley starts on the stroke
}

/**
 * Ends the show and logs its numbers: two seconds later, when the sky clock
 * and the edicts it held are really gone, or right `now`. What is still in the
 * air fades by itself.
 */
void NYShow_Finish(const char[] why, bool now = false)
{
	s_iShowLength = 0;
	s_iShells = 0;
	delete s_hShowTimer;
	if (!s_bCounting)
	{
		return;
	}
	if (s_hReportTimer == null)
	{
		strcopy(s_sWhy, sizeof(s_sWhy), why);
	}
	if (now)
	{
		delete s_hReportTimer;
		s_bCounting = false;
		NYFx_Report(s_sWhy);
	}
	else if (s_hReportTimer == null)
	{
		s_hReportTimer = CreateTimer(2.0, Timer_NYShowReport, _, TIMER_FLAG_NO_MAPCHANGE);
	}
}

public Action Timer_NYShowReport(Handle timer)
{
	s_hReportTimer = null;
	s_bCounting = false;
	NYFx_Report(s_sWhy);
	return Plugin_Stop;
}

/** Between midnights: one burst in front of every player, from a quarter of the budget. */
void NYShow_Light()
{
	if (s_bCounting)
	{
		return; // a countdown or a show is on
	}
	int share = NYFx_Budget() / 4;
	for (int client = 1; client <= MaxClients && share > 0; client++)
	{
		if (Seasonal_IsHuman(client) && NYFx_LoadOf(client) == 0) // else someone else's burst is in view
		{
			NYShow_BurstFor(client, NY_KIND_BIG, share);
		}
	}
}

public Action Timer_NYShow(Handle timer)
{
	if (NY_StageAt(GetTime() - s_iShowAt, s_iShowLength) == NyStage_Over)
	{
		s_hShowTimer = null;
		s_iShowLength = 0; // no confetti on kills any more; NYShow_Finish logs the numbers
		return Plugin_Stop;
	}
	NYShow_Tick();
	return Plugin_Continue;
}

/** Half a second of the show: the shells sent up last time burst, then new shells, confetti and bursts for the players with room. */
static void NYShow_Tick()
{
	NyStage stage = NY_StageAt(GetTime() - s_iShowAt, s_iShowLength);
	int budget = NYFx_Budget();
	int share = NY_StageBudget(budget, stage);
	int up = s_iShells;
	s_iShells = 0;
	if (share <= 0)
	{
		return;
	}
	for (int i = 0; i < up; i++)
	{
		NYFx_Launch(s_flShells[i], NY_KIND_BIG, budget, budget, NYS_SEE);
	}
	bool full = stage != NyStage_Steady;
	bool mvm = Seasonal_IsMvM();
	int shells = full ? NYS_SHELLS / 2 : GetRandomInt(0, 1);
	for (int i = 0; i < shells && !(mvm && i > 0); i++)
	{
		NYShow_Shell();
	}
	for (int i = 0; i < (mvm ? 1 : 4) && full && s_iPlaces > 0; i++)
	{
		NYFx_Launch(s_flPlaces[s_iPlace], NY_KIND_CONFETTI, budget, budget, NYS_SEE_CONFETTI);
		s_iPlace = (s_iPlace + 1) % s_iPlaces;
	}
	float now = GetGameTime();
	if (now >= s_flNextRain)
	{
		s_flNextRain = now + (full ? 3.0 : 8.0) * (mvm ? 2.0 : 1.0);
		for (int client = 1; client <= MaxClients; client++)
		{
			if (Seasonal_IsHuman(client))
			{
				NYShow_Rain(client, budget);
			}
		}
	}
	int left = NYS_TICK_BURSTS;
	int first = s_iNextViewer;
	for (int n = 0; n < MaxClients && left > 0; n++)
	{
		int client = (first + n) % MaxClients + 1;
		if (!Seasonal_IsHuman(client) || NYFx_LoadOf(client) >= share)
		{
			continue;
		}
		NYShow_BurstFor(client, GetRandomInt(NY_KIND_BIG, NY_KIND_MID), share);
		s_iNextViewer = client % MaxClients; // the one after them starts the next tick
		left--;
	}
}

/** A shell from the open ground somewhere on the map: its climb now, its burst on the next tick. */
static void NYShow_Shell()
{
	float ground[3], burstZ;
	if (s_iShells >= NYS_SHELLS || !Sky_LaunchSpot(ground, burstZ))
	{
		return; // an indoor map: the bursts in front of the players only
	}
	float top[3];
	top = ground;
	top[2] += (burstZ - ground[2]) * GetRandomFloat(0.4, 1.0);
	s_flShells[s_iShells++] = top;
	NYFx_Streak(ground, top, NYS_SEE, NYS_TICK);
}

/**
 * A burst in front of `client` and over their aim, as far as the room they
 * are in allows: what is far off is big, what is near is small. Everyone else
 * with a clear view of it sees it too, unless it is for `only` one player.
 */
static void NYShow_BurstFor(int client, int kind, int budget, int only = 0)
{
	float eye[3], angles[3], dir[3], pos[3];
	GetClientEyePosition(client, eye);
	float reach = 0.0;
	for (int attempt = 0; attempt < 3 && reach < NYS_NEAR; attempt++)
	{
		GetClientEyeAngles(client, angles);
		angles[0] = GetRandomFloat(-50.0, -8.0);
		angles[1] += GetRandomFloat(-55.0, 55.0);
		angles[2] = 0.0;
		GetAngleVectors(angles, dir, NULL_VECTOR, NULL_VECTOR);
		reach = GetRandomFloat(900.0, NYS_FAR);
		NYShow_Along(eye, dir, reach, pos);
		TR_TraceRayFilter(eye, pos, MASK_SOLID_BRUSHONLY, RayType_EndPoint, NYFx_TraceView);
		if (TR_StartSolid())
		{
			reach = 0.0;
		}
		else if (TR_DidHit())
		{
			TR_GetEndPosition(pos);
			reach = GetVectorDistance(eye, pos) - 64.0; // clear of the wall or the sky
		}
	}
	if (reach < NYS_NEAR)
	{
		NYFx_NoSpot();
		return;
	}
	if (kind == NY_KIND_BIG && reach < 900.0)
	{
		kind = NY_KIND_MID;
	}
	if (kind == NY_KIND_MID && reach < 500.0)
	{
		kind = NY_KIND_SPARK;
	}
	float most = kind == NY_KIND_BIG ? NYS_FAR : (kind == NY_KIND_MID ? 1100.0 : 700.0);
	NYShow_Along(eye, dir, reach < most ? reach : most, pos);
	NYFx_Launch(pos, kind, budget - NYFx_LoadOf(client), budget, NYS_SEE_BURST, only);
}

static void NYShow_Along(const float from[3], const float dir[3], float distance, float to[3])
{
	for (int axis = 0; axis < 3; axis++)
	{
		to[axis] = from[axis] + dir[axis] * distance;
	}
}

/** Confetti falling around a player, on their own screen. */
static void NYShow_Rain(int client, int budget)
{
	float eye[3], pos[3];
	GetClientEyePosition(client, eye);
	pos = eye;
	pos[2] += 160.0;
	TR_TraceRayFilter(eye, pos, MASK_SOLID_BRUSHONLY, RayType_EndPoint, NYFx_TraceView);
	if (TR_DidHit())
	{
		TR_GetEndPosition(pos);
		pos[2] -= 16.0;
	}
	NYFx_Launch(pos, NY_KIND_RAIN, budget, budget, NYS_SEE_KILL, client);
}

/** The spawn doors (else some spawn points) and the objectives. */
static void NYShow_FindPlaces()
{
	s_iPlaces = 0;
	s_iPlace = 0;
	NYShow_AddPlaces("func_respawnroomvisualizer", 16, 0.0);
	if (s_iPlaces == 0)
	{
		NYShow_AddPlaces("info_player_teamspawn", 8, 96.0);
	}
	NYShow_AddPlaces("team_control_point", 8, 128.0);
	NYShow_AddPlaces("item_teamflag", 4, 96.0);
	NYShow_AddPlaces("mapobj_cart_dispenser", 2, 128.0);
}

static void NYShow_AddPlaces(const char[] classname, int most, float over)
{
	int entity = -1;
	for (int added = 0; added < most && s_iPlaces < NYS_PLACES; added++)
	{
		entity = FindEntityByClassname(entity, classname);
		if (entity == -1)
		{
			return;
		}
		// The middle: a brush entity's own origin is often the world's.
		float pos[3], mins[3], maxs[3];
		GetEntPropVector(entity, Prop_Data, "m_vecAbsOrigin", pos);
		GetEntPropVector(entity, Prop_Send, "m_vecMins", mins);
		GetEntPropVector(entity, Prop_Send, "m_vecMaxs", maxs);
		for (int axis = 0; axis < 3; axis++)
		{
			s_flPlaces[s_iPlaces][axis] = pos[axis] + (mins[axis] + maxs[axis]) * 0.5;
		}
		s_flPlaces[s_iPlaces][2] += over;
		s_iPlaces++;
	}
}

/** A kill while the show runs: a little confetti for the players near it. */
public void Event_NYShowDeath(Event event, const char[] name, bool dontBroadcast)
{
	float now = GetGameTime();
	if (s_iShowLength == 0 || now < s_flNextKill || (event.GetInt("death_flags") & SNOW_DEATH_FEIGN))
	{
		return;
	}
	int victim = GetClientOfUserId(event.GetInt("userid"));
	int attacker = GetClientOfUserId(event.GetInt("attacker"));
	int budget = NYFx_Budget();
	if (victim == 0 || attacker == 0 || attacker == victim || budget <= 0)
	{
		return;
	}
	s_flNextKill = now + (Seasonal_IsMvM() ? 2.0 : 0.3);
	float pos[3];
	GetClientAbsOrigin(victim, pos);
	pos[2] += 48.0;
	NYFx_Launch(pos, NY_KIND_RAIN, budget, budget, NYS_SEE_KILL);
}
