// titan-mvm: where Chaos mode (chaos.sp, #693) may run, judged on the mission running now.
//
// The current popfile is looked at once, and again whenever it changes, so a mission switch
// (menu, vote, Warden) counts at once (#1291). Its name and difficulty come from the mission
// list (catalog.sp), else TF2's own missions (mission.sp): a "666" difficulty, or "nightmare" in
// the popfile's name, is a Nightmare mission (Chaos_IsNightmare, chaos-pure.sp). Ghost Town 666
// (mvm_ghost_town_666) has no "nightmare" in its name, which the name check alone missed.
//
// Every new mission, a refused !chaos and a passed vote log the decision:
//   Chaos mode allowed: Ghost Town 666 (Nightmare) [mvm_ghost_town_666, new mission]

static bool g_bChaosJudged;
static char g_sChaosJudgedPopfile[PLATFORM_MAX_PATH];
static char g_sChaosMissionLabel[64];
static char g_sChaosMissionWhy[64];       // "Nightmare", "Machine Attacks map", "" for neither

void ChaosMission_OnMapStart()
{
	g_bChaosJudged = false;
}

/** Chaos may run here: the convar, and a Machine Attacks map, a Nightmare mission or titan_mvm_ma_vanilla (#307). */
bool Chaos_Here()
{
	char label[64], why[64];
	return Chaos_Check(label, sizeof(label), why, sizeof(why));
}

/** Chaos_Here, with the mission's name in `label` and why it may run or not in `why`. */
bool Chaos_Check(char[] label, int labelLen, char[] why, int whyLen)
{
	bool allowed = Chaos_MissionAllowed(label, labelLen, why, whyLen);
	if (!g_cvChaos.BoolValue)
	{
		strcopy(why, whyLen, "titan_mvm_chaos 0");
		return false;
	}
	if (!Mvm_Playing())
	{
		strcopy(why, whyLen, "no MvM game");
		return false;
	}
	return allowed;
}

/** The current mission allows Chaos (convars aside): Nightmare, Machine Attacks map or titan_mvm_ma_vanilla. */
bool Chaos_MissionAllowed(char[] label, int labelLen, char[] why, int whyLen)
{
	Chaos_JudgeMission();
	strcopy(label, labelLen, g_sChaosMissionLabel);
	if (g_sChaosMissionWhy[0] != '\0')
	{
		strcopy(why, whyLen, g_sChaosMissionWhy);
		return true;
	}
	if (MaVanilla_On())
	{
		strcopy(why, whyLen, "titan_mvm_ma_vanilla 1");
		return true;
	}
	strcopy(why, whyLen, "no Nightmare mission, no Machine Attacks map");
	return false;
}

/** A mission (popfile) runs that was not judged yet; it is judged now. */
bool Chaos_NewMission()
{
	return Chaos_JudgeMission() && g_sChaosJudgedPopfile[0] != '\0' && Mvm_IsMvM();
}

/** Logs whether Chaos may run on the current mission, and why; `when` names the occasion. */
void Chaos_LogCheck(const char[] when)
{
	char label[64], why[64];
	bool ok = Chaos_Check(label, sizeof(label), why, sizeof(why));
	LogMessage("Chaos mode %s: %s (%s) [%s, %s]", ok ? "allowed" : "refused", label, why, g_sChaosJudgedPopfile, when);
}

/** Looks at the mission running now, once per popfile. True when it is new since the last call. */
static bool Chaos_JudgeMission()
{
	char popfile[PLATFORM_MAX_PATH];
	Mvm_Popfile(popfile, sizeof(popfile));
	if (g_bChaosJudged && StrEqual(popfile, g_sChaosJudgedPopfile, false))
	{
		return false;
	}
	g_bChaosJudged = true;
	strcopy(g_sChaosJudgedPopfile, sizeof(g_sChaosJudgedPopfile), popfile);

	char map[PLATFORM_MAX_PATH], tier[16], stockTier[8];
	GetCurrentMap(map, sizeof(map));
	MissionEntry entry;
	if (popfile[0] != '\0' && Catalog_Find(popfile, entry))
	{
		strcopy(g_sChaosMissionLabel, sizeof(g_sChaosMissionLabel), entry.label);
		Catalog_TierName(entry.tier, tier, sizeof(tier));
	}
	else if (popfile[0] != '\0' && Mission_Stock(popfile, g_sChaosMissionLabel, sizeof(g_sChaosMissionLabel), stockTier, sizeof(stockTier)))
	{
		Catalog_TierName(Catalog_TierOf(stockTier), tier, sizeof(tier));
	}
	else if (popfile[0] != '\0')
	{
		strcopy(g_sChaosMissionLabel, sizeof(g_sChaosMissionLabel), popfile);
		tier[0] = '\0';
	}
	else
	{
		strcopy(g_sChaosMissionLabel, sizeof(g_sChaosMissionLabel), map);
		tier[0] = '\0';
	}

	if (Chaos_IsNightmare(popfile, tier))
	{
		strcopy(g_sChaosMissionWhy, sizeof(g_sChaosMissionWhy), "Nightmare");
	}
	else if (Chaos_AllowedOn(map, popfile, tier))
	{
		strcopy(g_sChaosMissionWhy, sizeof(g_sChaosMissionWhy), "Machine Attacks map");
	}
	else
	{
		g_sChaosMissionWhy[0] = '\0';
	}
	return true;
}
