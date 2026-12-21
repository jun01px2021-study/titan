// titan-legends: how big and how often (#1052, with #862's per-human health).
// The legend robot's health is the roster's robot health times
// (1 + titan_legends_scale_per_human x humans in a team, up to
// titan_legends_scale_humans_cap) times the mode's multiplier (MvM Normal,
// Intermediate, Advanced, Expert or Wave 666 from the mission name; Attack on
// Teufort; a normal server), never more than the pool left at its spawn or
// 200,000 (Legends_ScaledRobotHealth, Legends_RobotHealth). When a human joins
// or leaves mid-fight the robot is rescaled at the same health fraction
// (Legends_RescaleHealth). The seconds between legends (#910's one-wave
// interval, a normal server's cadence) shrink with more humans
// (Legends_ScaledInterval). The pool and the credited damage per hit do not
// change. Each spawn writes one line to the server log (Scale_LogSpawn).

static ConVar s_cvPerHuman;
static ConVar s_cvHumansCap;
static ConVar s_cvModeMult[LegendMode_Count];
static ConVar s_cvIntervalPerHuman;
static ConVar s_cvIntervalMin;

/* The legend spawning last: its mode, the humans its health was scaled for, the pool at its spawn. */
static int s_iMode;
static int s_iHumans;
/** The humans each legend out (by slot) was last scaled for, and its pool at its spawn (#1080). */
static int s_iSlotHumans[MAX_LEGENDS_ACTIVE];
static int s_iSlotPool[MAX_LEGENDS_ACTIVE];
static int s_iPool;

void Scale_Init()
{
	s_cvPerHuman = CreateConVar("titan_legends_scale_per_human", "0.5", "Legend robot health added per human in a team, as a share of the roster's robot health (0.5: 1.5x alone, 6x with 10 players)", _, true, 0.0);
	s_cvHumansCap = CreateConVar("titan_legends_scale_humans_cap", "32", "Most humans the legend robot's health and the spawn interval scale for", _, true, 0.0, true, 100.0);
	s_cvModeMult[LegendMode_Normal] = CreateConVar("titan_legends_scale_mvm_normal", "1.0", "Legend robot health multiplier on an MvM Normal mission (or one that names no difficulty)", _, true, 0.0);
	s_cvModeMult[LegendMode_Intermediate] = CreateConVar("titan_legends_scale_mvm_intermediate", "1.15", "Legend robot health multiplier on an MvM Intermediate mission", _, true, 0.0);
	s_cvModeMult[LegendMode_Advanced] = CreateConVar("titan_legends_scale_mvm_advanced", "1.3", "Legend robot health multiplier on an MvM Advanced mission", _, true, 0.0);
	s_cvModeMult[LegendMode_Expert] = CreateConVar("titan_legends_scale_mvm_expert", "1.5", "Legend robot health multiplier on an MvM Expert mission", _, true, 0.0);
	s_cvModeMult[LegendMode_666] = CreateConVar("titan_legends_scale_mvm_666", "2.0", "Legend robot health multiplier on an MvM Wave 666 mission", _, true, 0.0);
	s_cvModeMult[LegendMode_Aot] = CreateConVar("titan_legends_scale_aot", "1.0", "Legend robot health multiplier on Attack on Teufort", _, true, 0.0);
	s_cvModeMult[LegendMode_Pub] = CreateConVar("titan_legends_scale_normal", "1.0", "Legend robot health multiplier on a normal server (the neutral legend)", _, true, 0.0);
	s_cvIntervalPerHuman = CreateConVar("titan_legends_interval_per_human", "0.1", "Seconds between legends divided by (1 + this x humans past the first): more players, more legends", _, true, 0.0);
	s_cvIntervalMin = CreateConVar("titan_legends_interval_min", "120", "Fewest seconds between legends however many humans play (unless the base interval is lower)", _, true, 0.0);
}

/** The popfile of the running MvM mission without path or extension, "" when none. */
static void Scale_Mission(char[] out, int maxlen)
{
	out[0] = '\0';
	int resource = FindEntityByClassname(-1, "tf_objective_resource");
	if (resource == -1 || !HasEntProp(resource, Prop_Send, "m_iszMvMPopfileName"))
	{
		return;
	}
	char path[PLATFORM_MAX_PATH];
	GetEntPropString(resource, Prop_Send, "m_iszMvMPopfileName", path, sizeof(path));
	strcopy(out, maxlen, path[FindCharInString(path, '/', true) + 1]);
	int dot = FindCharInString(out, '.', true);
	if (dot != -1)
	{
		out[dot] = '\0';
	}
}

/** The mode now: the MvM difficulty, Attack on Teufort, or a normal server. */
static int Scale_Mode()
{
	if (Legends_IsMvM())
	{
		char mission[PLATFORM_MAX_PATH], path[PLATFORM_MAX_PATH], map[PLATFORM_MAX_PATH];
		Scale_Mission(mission, sizeof(mission));
		GetCurrentMap(path, sizeof(path));
		GetMapDisplayName(path, map, sizeof(map));
		return Legends_MissionTier(mission, map);
	}
	return g_bRobotServer ? LegendMode_Aot : LegendMode_Pub;
}

static float Scale_Multiplier(int mode)
{
	return s_cvModeMult[mode].FloatValue;
}

static int Scale_Health(int robotHealth, int humans)
{
	int scaled = Legends_ScaledRobotHealth(robotHealth, humans, s_cvPerHuman.FloatValue, s_cvHumansCap.IntValue, Scale_Multiplier(s_iMode));
	return Legends_RobotHealth(scaled, s_iPool);
}

/** The robot health of a legend spawning now; remembers its mode, humans and pool for the rescale. */
int Scale_SpawnHealth(const Legend legend)
{
	s_iMode = Scale_Mode();
	s_iHumans = Legends_CountHumans();
	s_iPool = legend.health;
	return Scale_Health(legend.robotHealth, s_iHumans);
}

/** `base` seconds between legends for the humans in a team now. */
float Scale_Interval(float base)
{
	return Legends_ScaledInterval(base, Legends_CountHumans(), s_cvIntervalPerHuman.FloatValue, s_cvHumansCap.IntValue, s_cvIntervalMin.FloatValue);
}

/** #910's one-wave interval for the humans now. */
float Scale_SingleWaveInterval()
{
	return Scale_Interval(g_cvSingleWaveInterval.FloatValue);
}

/** Each power tick: a human joined or left, so the robot takes its new health at the same fraction. */
void Scale_Tick(int client)
{
	int slot = Legends_SlotOf(client);
	int humans = Legends_CountHumans();
	if (slot == -1 || humans == s_iSlotHumans[slot] || SpawnOpts_HealthFixed(client)) // an admin's own health stays (#1081)
	{
		return;
	}
	s_iSlotHumans[slot] = humans;
	s_iPool = s_iSlotPool[slot]; // Scale_Health caps by this legend's pool
	int newMax = Scale_Health(g_Boss[slot].robotHealth, humans);
	if (newMax == g_iBossRobotHealth[slot])
	{
		return;
	}
	int health = Legends_RescaleHealth(GetClientHealth(client), g_iBossRobotHealth[slot], newMax);
	if (g_bAttrib)
	{
		TF2Attrib_SetByDefIndex(client, 26, float(newMax - Legends_ClassBaseHealth(g_Boss[slot].classType)));
	}
	g_iBossRobotHealth[slot] = newMax;
	SetEntityHealth(client, health);
	g_iBossLastHealth[slot] = health;
	LogMessage("Legend %s rescaled for %d humans: %d / %d health", g_Boss[slot].id, humans, health, newMax);
}

/**
 * The server log line of a legend's spawn (#1052), e.g.
 * titan-legends: legend spawn legend="Legend IV · Name" id=abc mode=mvm difficulty=expert humans=6 multiplier=1.50 health=60000 next_interval=200
 * next_interval is the seconds after it leaves before the next one may come:
 * the one-wave interval in MvM (0 in a mission of several waves: one per
 * wave), the cadence on a normal server, 0 on Attack on Teufort (one per round).
 */
void Scale_LogSpawn(int slot)
{
	s_iSlotHumans[slot] = s_iHumans;
	s_iSlotPool[slot] = s_iPool;
	char title[128], kind[16], difficulty[16];
	Legends_Title(g_Boss[slot], title, sizeof(title));
	Legends_ModeKind(s_iMode, kind, sizeof(kind));
	Legends_ModeDifficulty(s_iMode, difficulty, sizeof(difficulty));
	float next = 0.0;
	if (!g_bRobotServer)
	{
		next = Neutral_Interval();
	}
	else if (Legends_MaxWaves() == 1)
	{
		next = Scale_SingleWaveInterval();
	}
	// %.2f cuts off rather than rounds (1.3 logged as 1.29), so add half a step.
	LogToGame("titan-legends: legend spawn legend=\"%s\" id=%s mode=%s difficulty=%s humans=%d multiplier=%.2f health=%d next_interval=%.0f",
		title, g_Boss[slot].id, kind, difficulty, s_iHumans, Scale_Multiplier(s_iMode) + 0.005, g_iBossRobotHealth[slot], next);
}
