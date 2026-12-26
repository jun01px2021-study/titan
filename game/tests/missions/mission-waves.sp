/**
 * Only some waves of a mission, with any number of defenders (titantf/titan#2084). Part of mission-test.sp:
 *   -tmwaves 112,119,168   plays these waves, in this order, and no others
 *   -tmdefenders <1-10>    this many puppets, and titan-mvm scales the robots for them
 * waves.py makes these jobs and a copy of the mission in which support robots are called KEPT: the test never kills
 * those, so a wave that only goes on when the defenders beat its support robots gets stuck here.
 */
#define KEPT "Kept support"
#define WAVES_MOST 32

int g_only[WAVES_MOST], g_onlyCount, g_onlyAt, g_onlyAsked, g_onlyTries, g_onlyOk;
int g_defenders, g_sent, g_peak, g_limit, g_gap, g_sentAt;

void Waves_Init()
{
	char list[256], part[WAVES_MOST][8];
	GetCommandLineParam("-tmwaves", list, sizeof(list));
	int n = list[0] ? ExplodeString(list, ",", part, sizeof(part), sizeof(part[])) : 0;
	for (int i = 0; i < n; i++) if (StringToInt(part[i]) > 0) g_only[g_onlyCount++] = StringToInt(part[i]);
	g_defenders = GetCommandLineParamInt("-tmdefenders", 0);
	if (g_defenders > PUPPETS) g_defenders = PUPPETS;
	if (g_defenders > 0) g_puppets = g_defenders;
}

/** The mission is there: titan-mvm counts humans, and puppets are none. */
void Waves_Loaded()
{
	ConVar scale = FindConVar("titan_mvm_scale_defenders");
	if (g_defenders > 0 && scale != null) scale.SetInt(g_defenders);
	if (g_defenders > 0) Say("DEFENDERS %d%s", g_defenders, scale == null ? " without titan-mvm" : "");
	if (g_onlyCount) Say("ONLY waves=%d", g_onlyCount);
	if (g_defenders > 0) FindConVar("tf_mvm_min_players_to_start").SetInt(1); // as on the live servers (titan-server/cvars.sp)
}

void Waves_Begin()
{
	g_sent = g_peak = g_gap = g_limit = 0;
	g_sentAt = g_t;
}

void Waves_Sent()
{
	g_sent++;
	g_sentAt = g_t;
}

bool Waves_Kept(int c)
{
	char n[MAX_NAME_LENGTH];
	return GetClientName(c, n, sizeof(n)) && StrContains(n, KEPT) != -1;
}

/** Each second of a running wave: the most robots alive at once, and the longest time without a new one. */
void Waves_Look()
{
	int alive;
	for (int c = 1; c <= MaxClients; c++) if (IsClientInGame(c) && IsRobot(c)) alive++;
	if (alive > g_peak) g_peak = alive;
	if (g_t - g_sentAt > g_gap) g_gap = g_t - g_sentAt;
	int limit = FindConVar("tf_mvm_max_invaders").IntValue;
	if (limit != g_limit) Say("LIMIT wave=%d at %d: %d robots alive at once", g_wave, g_t - g_begun, limit);
	g_limit = limit;
}

/** A listed wave ended, one way or the other. The next one is asked for a few seconds later. */
void Waves_Next(bool ok)
{
	if (g_onlyAt >= g_onlyCount || g_wave != g_only[g_onlyAt]) return;
	g_onlyAt++;
	if (ok) g_onlyOk++;
	g_onlyTries = 0;
	g_onlyAsked = g_t;
}

/** Between waves: true while the next listed wave is not the one to come. */
bool Waves_Between()
{
	if (!g_onlyCount) return false;
	if (g_onlyAt >= g_onlyCount)
	{
		if (g_onlyOk == g_onlyCount) Say("COMPLETE at %d", g_t);
		Finish("");
		return true;
	}
	if (g_t < g_onlyAsked + 6) return true;
	int want = g_only[g_onlyAt];
	if (Res("m_nMannVsMachineWaveCount") == want) return false;
	if (++g_onlyTries > 10) { Finish("the game did not go to the next listed wave"); return true; }
	Say("GO to wave %d", want);
	ServerCommand("tf_mvm_jump_to_wave %d", want);
	g_onlyAsked = g_t;
	return true;
}
