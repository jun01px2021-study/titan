// Mission lifecycle (legacy titan/mission/function.sp): the periodic draw,
// sm_startmission, sm_setmission (a chosen pool entry), the objective draw
// from the pool, completion checks, completion (missions.complete) and expiry.

Handle g_hDrawTimer;
char g_sChosenKey[MISSION_KEY_LEN]; // sm_setmission: the pool entry the next draw starts ("" = random)

void Run_Init()
{
	RegAdminCmd("sm_startmission", Command_StartMission, ADMFLAG_ROOT, "Start a team mission (any argument forces the scoring mode).");
	RegAdminCmd("sm_setmission", Command_SetMission, ADMFLAG_ROOT, "Switch the team mission to the pool entry <key> now, replacing a running one. Without a key it lists this map's pool in the console.");
	CreateTimer(1.0, Timer_MissionTick, _, TIMER_REPEAT);
	g_cvInterval.AddChangeHook(Run_OnIntervalChanged);
	Run_ScheduleDraws();
}

static void Run_ScheduleDraws()
{
	delete g_hDrawTimer;
	g_hDrawTimer = CreateTimer(g_cvInterval.FloatValue, Timer_MissionDraw, _, TIMER_REPEAT);
}

public void Run_OnIntervalChanged(ConVar convar, const char[] oldValue, const char[] newValue)
{
	Run_ScheduleDraws();
}

void Run_OnMapStart()
{
	TitanMode_ReadGamemode(g_sServerType, sizeof(g_sServerType));
	g_sChosenKey[0] = '\0';
	Run_Reset();
}

/** Legacy Server_ResetMissions. */
void Run_Reset()
{
	for (int i = 0; i < MISSIONS_MAX; i++)
	{
		g_Objective[i].key[0] = '\0';
		g_Objective[i].name[0] = '\0';
		g_Objective[i].code[0] = '\0';
		g_Objective[i].basePoints = 0;
		g_Objective[i].points = 0;
		g_Objective[i].score = 0;
		g_Objective[i].redPoints = 0;
		g_Objective[i].bluePoints = 0;
	}
	g_iObjectiveCount = 0;
	g_bStarting = false;
	g_bScoring = false;
	g_iPlayingTo = 0;
	Scale_Reset();
	g_iRedScore = 0;
	g_iBlueScore = 0;
	g_flStartEngine = 0.0;
	g_iStartedAt = 0;
	g_sMissionKey[0] = '\0';
	Hud_ClearAll();
}

/** Legacy Timer_TeamMission: every 40 min, 40 % chance with at least 6 humans. */
public Action Timer_MissionDraw(Handle timer)
{
	if (!QL_IsFarm() && QL_CountHumans() >= g_cvMinPlayers.IntValue && GetRandomInt(1, 100) <= g_cvChance.IntValue)
	{
		Run_Start(false);
	}
	return Plugin_Continue;
}

public Action Command_StartMission(int client, int args)
{
	if (Mission_IsActive() || g_bStarting)
	{
		ReplyToCommand(client, "%sA team mission is already running.", TITAN_TAG_PLAIN);
		return Plugin_Handled;
	}
	Run_Start(args >= 1);
	return Plugin_Handled;
}

/** Index of the pool entry `key` (any case), -1 when this map's pool has none. */
static int Run_FindPool(const char[] key)
{
	MissionDef def;
	for (int i = 0; i < g_hPool.Length; i++)
	{
		g_hPool.GetArray(i, def);
		if (StrEqual(def.key, key, false))
		{
			return i;
		}
	}
	return -1;
}

/** sm_setmission without a key: this map's pool in the caller's console. */
static void Run_ListPool(int client)
{
	ReplyToCommand(client, "%sUsage: sm_setmission <key>. This map's pool has %d team missions (listed in the console).", TITAN_TAG_PLAIN, g_hPool.Length);
	MissionDef def;
	for (int i = 0; i < g_hPool.Length; i++)
	{
		g_hPool.GetArray(i, def);
		PrintToConsole(client, "  %s  %s (%s, goal %d)%s", def.key, def.name, def.code, def.points,
			Law_CodeFitsMap(def.code) ? "" : " - not on this map");
	}
}

/**
 * sm_setmission <key>: start the pool entry `key` (single mode) through the
 * usual announcement and 3 s draw. A running mission ends first, unrewarded;
 * a draw already announced takes the chosen key instead of a random one.
 */
public Action Command_SetMission(int client, int args)
{
	if (args < 1)
	{
		Run_ListPool(client);
		return Plugin_Handled;
	}
	char key[MISSION_KEY_LEN];
	GetCmdArg(1, key, sizeof(key));
	int index = Run_FindPool(key);
	if (index == -1)
	{
		ReplyToCommand(client, "%sNo team mission \"%s\" in this map's pool; sm_setmission alone lists the keys.", TITAN_TAG_PLAIN, key);
		return Plugin_Handled;
	}
	MissionDef def;
	g_hPool.GetArray(index, def);
	if (!Law_CodeFitsMap(def.code))
	{
		ReplyToCommand(client, "%s\"%s\" (%s) can't happen on this map: it has no such objective.", TITAN_TAG_PLAIN, def.name, def.code);
		return Plugin_Handled;
	}
	bool replaced = Mission_IsActive();
	if (replaced)
	{
		Run_Reset();
	}
	strcopy(g_sChosenKey, sizeof(g_sChosenKey), def.key);
	Run_Start(false);
	LogAction(client, -1, "\"%L\" set the team mission to \"%s\" (%s, %s)%s.", client, def.name, def.key, def.code,
		replaced ? ", replacing the running one" : "");
	ReplyToCommand(client, "%sTeam mission set to %s (%s); it starts in 3 seconds.", TITAN_TAG_PLAIN, def.name, def.key);
	return Plugin_Handled;
}

/** Legacy Server_StartMission: announce, then draw the objectives 3 s later. */
void Run_Start(bool forced)
{
	if (Mission_IsActive() || g_bStarting)
	{
		return;
	}
	g_bStarting = true;
	for (int client = 1; client <= MaxClients; client++)
	{
		if (QL_IsHuman(client) && g_bMissions[client])
		{
			Hud_Center(client, "M I S S I O N   T I M E");
			EmitSoundToClient(client, g_sMissionStartSounds[GetRandomInt(0, sizeof(g_sMissionStartSounds) - 1)]);
			EmitSoundToClient(client, g_sMissionStartSounds[GetRandomInt(0, sizeof(g_sMissionStartSounds) - 1)]);
		}
	}
	CreateTimer(3.0, Timer_MissionStart, forced, TIMER_FLAG_NO_MAPCHANGE);
}

/**
 * Compile a pool entry's rule into objective `slot`. False (and logged) when it
 * can't be read in full: such a mission is never drawn. A team has no life or
 * timer of its own, so streak and timer rules don't work here either.
 */
static bool Run_CompileRule(MissionDef def, int slot)
{
	JSONObject filter = def.filter[0] != '\0' ? JSONObject.FromString(def.filter) : null; // null too when cut off
	bool read = Law_CompileFilter(filter, g_ObjectiveFilter[slot]);
	LawExtra extra;
	Law_CompileExtra(filter, extra);
	delete filter;
	if (!read)
	{
		Law_ReportUnread("mission", def.key, def.name);
		return false;
	}
	if (Law_ExtraIsStateful(extra))
	{
		LogError("Mission \"%s\" (%s) has a streak or timer rule, which team missions don't support.", def.name, def.key);
		return false;
	}
	return true;
}

/**
 * Pick `count` distinct pool entries (scoring mode: only those with a score)
 * whose code can happen on this map: never the bomb on a payload map (#776),
 * also when the pool was fetched before the map's objective was known.
 */
static int Run_Draw(int count, bool scoring)
{
	ArrayList candidates = new ArrayList();
	MissionDef def;
	for (int i = 0; i < g_hPool.Length; i++)
	{
		g_hPool.GetArray(i, def);
		if (scoring && def.score <= 0)
		{
			continue;
		}
		if (!Law_CodeFitsMap(def.code))
		{
			LogMessage("Mission \"%s\" (%s, %s) left out: this map has no such objective.", def.name, def.key, def.code);
			continue;
		}
		candidates.Push(i);
	}
	int drawn = 0;
	while (drawn < count && candidates.Length > 0)
	{
		int pick = GetRandomInt(0, candidates.Length - 1);
		g_hPool.GetArray(candidates.Get(pick), def);
		candidates.Erase(pick);
		if (!Run_CompileRule(def, drawn))
		{
			continue;
		}
		Run_Fill(drawn, def);
		drawn++;
	}
	delete candidates;
	return drawn;
}

/** Objective `slot` from a pool entry whose rule is already compiled into it. */
static void Run_Fill(int slot, MissionDef def)
{
	strcopy(g_Objective[slot].key, MISSION_KEY_LEN, def.key);
	strcopy(g_Objective[slot].name, MISSION_NAME_LEN, def.name);
	strcopy(g_Objective[slot].code, 64, def.code);
	g_Objective[slot].basePoints = def.points;
	g_Objective[slot].points = def.points; // scaled by Scale_Start
	g_Objective[slot].score = def.score;
	g_Objective[slot].redPoints = 0;
	g_Objective[slot].bluePoints = 0;
}

/** The sm_setmission entry as the only objective: 1, or 0 when it left the pool or its rule can't be read (logged). */
static int Run_DrawChosen(const char[] key)
{
	int index = Run_FindPool(key);
	if (index == -1)
	{
		LogError("Team mission \"%s\" set by sm_setmission left the pool before it started.", key);
		return 0;
	}
	MissionDef def;
	g_hPool.GetArray(index, def);
	if (!Run_CompileRule(def, 0))
	{
		return 0;
	}
	Run_Fill(0, def);
	return 1;
}

/** Legacy Timer_TeamMission_Start + T_GetMissions. */
public Action Timer_MissionStart(Handle timer, any forced)
{
	g_bStarting = false;
	char chosen[MISSION_KEY_LEN];
	strcopy(chosen, sizeof(chosen), g_sChosenKey);
	g_sChosenKey[0] = '\0';
	if (Mission_IsActive())
	{
		return Plugin_Stop;
	}
	bool scoring = false;
	int drawn = 0;
	if (chosen[0] != '\0')
	{
		drawn = Run_DrawChosen(chosen);
	}
	else
	{
		scoring = view_as<bool>(forced) || GetRandomInt(1, 10) == 1;
		drawn = Run_Draw(scoring ? GetRandomInt(2, MISSIONS_MAX) : 1, scoring);
	}
	if (drawn == 0)
	{
		Titan_PrintToChatAll("Couldn't find any missions.");
		Run_Reset();
		return Plugin_Stop;
	}
	g_iObjectiveCount = drawn;
	g_bScoring = scoring;
	Scale_Start();
	g_flStartEngine = GetEngineTime();
	g_iStartedAt = TitanAPI_Now();
	Format(g_sMissionKey, sizeof(g_sMissionKey), "m-%d-%d", g_iStartedAt, GetRandomInt(1000, 9999));
	Hud_ShowStartPanel();
	Hud_Tick();
	return Plugin_Stop;
}

/** Legacy Server_CheckMissions. */
void Run_Check()
{
	if (g_bScoring)
	{
		if (g_iBlueScore >= g_iPlayingTo)
		{
			Run_Complete(view_as<int>(TFTeam_Blue));
		}
		else if (g_iRedScore >= g_iPlayingTo)
		{
			Run_Complete(view_as<int>(TFTeam_Red));
		}
		return;
	}
	int blue = 0;
	int red = 0;
	for (int i = 0; i < g_iObjectiveCount; i++)
	{
		if (g_Objective[i].bluePoints >= g_Objective[i].points)
		{
			blue++;
		}
		if (g_Objective[i].redPoints >= g_Objective[i].points)
		{
			red++;
		}
	}
	if (blue == g_iObjectiveCount)
	{
		Run_Complete(view_as<int>(TFTeam_Blue));
	}
	else if (red == g_iObjectiveCount)
	{
		Run_Complete(view_as<int>(TFTeam_Red));
	}
}

/**
 * Legacy Server_CompleteMission: the winners are the humans of `team`. The
 * server validates the run (pool objectives, duration, players, 30 min
 * spacing, goals against its own peak of players) and pays them; the notices
 * announce the rewards.
 */
void Run_Complete(int team)
{
	char teamName[8];
	if (!Mission_TeamName(team, teamName, sizeof(teamName)))
	{
		return;
	}
	JSONObject payload = new JSONObject();
	JSONArray objectives = new JSONArray();
	JSONArray goals = new JSONArray();
	for (int i = 0; i < g_iObjectiveCount; i++)
	{
		objectives.PushString(g_Objective[i].key);
		if (!g_bScoring)
		{
			goals.PushInt(g_Objective[i].points);
		}
	}
	if (g_bScoring)
	{
		goals.PushInt(g_iPlayingTo);
	}
	JSONArray winners = new JSONArray();
	char steamId[24];
	for (int client = 1; client <= MaxClients; client++)
	{
		if (!QL_IsHuman(client))
		{
			continue;
		}
		if (GetClientTeam(client) == team)
		{
			Hud_Center(client, "C O N T R A C T   C O M P L E T E");
			if (g_bMissions[client])
			{
				EmitSoundToClient(client, MISSION_SOUND_WIN);
				EmitSoundToClient(client, MISSION_SOUND_WIN);
			}
			Law_Progress(client, 0, LAW_WIN_TEAMMISSION);
			if (winners.Length < 64 && TitanAPI_GetSteamId64(client, steamId, sizeof(steamId)))
			{
				winners.PushString(steamId);
			}
		}
		else if (GetClientTeam(client) > 1)
		{
			Hud_Center(client, "M I S S I O N   F A I L E D");
		}
	}
	payload.Set("goals", goals);
	payload.SetString("missionKey", g_sMissionKey);
	payload.SetString("mode", g_bScoring ? "scoring" : "single");
	payload.Set("objectives", objectives);
	payload.SetInt("peakHumans", g_iGoalHumans);
	payload.SetInt("startedAt", g_iStartedAt);
	payload.SetString("team", teamName);
	payload.Set("winners", winners);
	if (winners.Length > 0)
	{
		TitanAPI_Emit(0, TITAN_EV_MISSIONS_COMPLETE, payload, TITAN_EV_MISSIONS_COMPLETE_FLAGS);
	}
	delete objectives;
	delete goals;
	delete winners;
	delete payload;
	Run_Reset();
}

/** 1 s tick: expiry (legacy Timer_TeamMission_Expire), goal raises and the side panels. */
public Action Timer_MissionTick(Handle timer)
{
	if (!Mission_IsActive())
	{
		return Plugin_Continue;
	}
	if (GetEngineTime() - g_flStartEngine >= float(MISSION_TIME))
	{
		Run_Reset();
		Hud_CenterAll("M I S S I O N   E X P I R E D");
		return Plugin_Continue;
	}
	Scale_Tick();
	if (!Mission_IsActive())
	{
		return Plugin_Continue; // completed by the check before a raise
	}
	Hud_Tick();
	return Plugin_Continue;
}
