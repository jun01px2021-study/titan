// titan-mvm: one log line for every wave that ends, on every MvM map (titantf/titan#1855), so a change
// of the scaling can use real numbers:
//
//   MvM wave result: won wave 3/7 map=mvm_decoy mission=mvm_decoy_adv_ambush difficulty=advanced
//   x1000=1 defenders=6 (5 at the start, most 7) health=x7.15 damage=x1.15 seconds=212
//
// Health and damage are TF2's population multipliers at the end of the wave, the x1000 factor, the
// upgrades and the difficulty in them. When the last defender left, the numbers before that count.
//
// Included after scale-x1000.sp by titan-mvm.sp.

static bool s_bRuns;       // a wave runs that began while the plugin was there
static float s_fBegan;     // game time
static int s_iWave;
static int s_iFirst;       // defenders at the start
static int s_iMost;
static int s_iLast;        // defenders at the last look with any
static float s_fHealth = 1.0;
static float s_fDamage = 1.0;

void ScaleResult_Init()
{
	HookEvent("mvm_begin_wave", Event_ScaleResultBegin, EventHookMode_PostNoCopy);
	HookEvent("mvm_wave_complete", Event_ScaleResultEnd);
	HookEvent("mvm_wave_failed", Event_ScaleResultEnd);
}

void ScaleResult_Reset()
{
	s_bRuns = false;
}

/** The defenders and the scaling now, kept when nobody is on RED any more. */
void ScaleResult_Look()
{
	int defenders = Scale_Defenders();
	if (!s_bRuns || defenders <= 0)
	{
		return;
	}
	ConVar health = FindConVar("tf_populator_health_multiplier");
	ConVar damage = FindConVar("tf_populator_damage_multiplier");
	s_iLast = defenders;
	s_iMost = defenders > s_iMost ? defenders : s_iMost;
	s_fHealth = health == null ? 1.0 : health.FloatValue;
	s_fDamage = damage == null ? 1.0 : damage.FloatValue;
}

public void Event_ScaleResultBegin(Event event, const char[] name, bool dontBroadcast)
{
	if (!Mvm_Playing())
	{
		return;
	}
	s_bRuns = true;
	s_fBegan = GetGameTime();
	s_iWave = Mvm_CurrentWave();
	s_iFirst = Scale_Defenders();
	s_iMost = 0;
	s_iLast = 0;
	s_fHealth = 1.0;
	s_fDamage = 1.0;
	ScaleResult_Look();
}

public void Event_ScaleResultEnd(Event event, const char[] name, bool dontBroadcast)
{
	if (!s_bRuns)
	{
		return;
	}
	ScaleResult_Look();
	s_bRuns = false;
	char map[PLATFORM_MAX_PATH];
	GetCurrentMap(map, sizeof(map));
	char mission[PLATFORM_MAX_PATH];
	Mvm_Popfile(mission, sizeof(mission));
	char difficulty[16];
	Titan_TierName(Titan_CurrentTier(), difficulty, sizeof(difficulty));
	LogMessage("MvM wave result: %s wave %d/%d map=%s mission=%s difficulty=%s x1000=%d defenders=%d (%d at the start, most %d) health=x%.2f damage=x%.2f seconds=%.0f", StrEqual(name, "mvm_wave_complete") ? "won" : "lost", s_iWave, Mvm_TotalWaves(), map, mission, difficulty, Scale_X1000() ? 1 : 0, s_iLast, s_iFirst, s_iMost, s_fHealth, s_fDamage, GetGameTime() - s_fBegan);
}
