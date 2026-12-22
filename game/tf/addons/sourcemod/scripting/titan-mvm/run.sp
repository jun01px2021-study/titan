// titan-mvm: Escort, Raid and Demolition runs on mvm_ maps (#1095, ported from Renown's
// mission_end.inc, one_wave.inc, run_outcome.inc and exp_endless.inc).
//
// A run is picked like a mission in !mission (menu.sp, a vote or an admin through vote.sp). It
// reloads the running mission at wave 1 and turns on TF2's endless waves, so the robots keep
// coming in batches. The first wave start makes it live and starts the clock:
//   Escort      walk the Civilian (run-civilian.sp) to the robots' side, leg by leg
//   Raid        capture the points on the robots' side one after another (run-raid.sp)
//   Demolition  destroy the robot sentries on the robots' side (run-raid.sp, renowntf/renown#8)
//   Civilian    keep 3 friendly Engineers alive until the clock runs out (run-engineers.sp, #1096)
// It is won at its goal; it is lost when the Civilian or an Engineer dies, the clock runs out
// (Civilian: that is its win) or the robots take the wave. A game_round_win shows the result,
// readying up is held, a HUD line counts down ("Escort won · next mission in 18 s") and then a normal mission loads: a random one of the map,
// or the one voted for meanwhile. A finished run never starts again (run-pure.sp Run_Next).
//
// Rewards: base XP through titan-economy (`missionCompleted` for a win, `waveCompleted` for a
// leg, point or sentry, both with their daily caps there), at most titan_mvm_run_xp_cap a run.

#define RUN_TICK 0.25
#define RUN_SOUND_START "player/cyoa_pda_beep8.wav"
#define RUN_SOUND_STEP "ui/scored.wav"
#define RUN_SOUND_WON "mvm/mvm_bought_upgrade.wav"
#define RUN_SOUND_LOST "ui/notification_alert.wav"

ConVar g_cvRunOn[RUN_KINDS];
static ConVar g_cvRunSeconds;
static ConVar g_cvRunCivilianSeconds;
static ConVar g_cvRunEndSeconds;
static ConVar g_cvRunWinXp;
static ConVar g_cvRunStepXp;
static ConVar g_cvRunXpCap;
ConVar g_cvRunHitCap;
ConVar g_cvRunModel;

RunPhase g_RunPhase = RunPhase_Idle;
int g_iRunKind = RUN_NONE;
static bool g_bRunWon;
static int g_iRunSerial;            // a new value stops the old run's timers
static int g_iRunTicks;
static float g_fRunEndsAt;          // engine time the clock runs out
static float g_fRunSeconds;         // seconds on the clock of the live run
static float g_fRunNextAt;          // engine time the next mission loads
static int g_iRunPaid[MAXPLAYERS + 1];
static Handle g_hRunHud;

// TF2's endless waves while a run is armed or live; the server's values come back after.
static const char g_sRunEndless[][] = { "tf_mvm_endless_force_on", "tf_mvm_endless_bot_cash", "tf_mvm_endless_tank_boost", "tf_mvm_endless_wait_time" };
static const float g_fRunEndlessValue[] = { 1.0, 30.0, 0.0, 3.0 };
static float g_fRunEndlessBefore[] = { -1.0, -1.0, -1.0, -1.0 };

void Run_Init()
{
	g_cvRunOn[RUN_ESCORT] = CreateConVar("titan_mvm_escort", "1", "Offer the Escort run (walk the Civilian to the robots' side) in the mission menu of mvm_ maps (0 off)", _, true, 0.0, true, 1.0);
	g_cvRunOn[RUN_RAID] = CreateConVar("titan_mvm_raid", "1", "Offer the Raid run (capture the points on the robots' side) in the mission menu of mvm_ maps (0 off)", _, true, 0.0, true, 1.0);
	g_cvRunOn[RUN_DEMOLITION] = CreateConVar("titan_mvm_demolition", "1", "Offer the Demolition run (destroy the robot sentries) in the mission menu of mvm_ maps (0 off)", _, true, 0.0, true, 1.0);
	g_cvRunOn[RUN_CIVILIAN] = CreateConVar("titan_mvm_civilian", "1", "Offer the Civilian run (keep 3 friendly Engineers alive) in the mission menu of mvm_ maps (0 off)", _, true, 0.0, true, 1.0);
	g_cvRunSeconds = CreateConVar("titan_mvm_run_seconds", "600", "Seconds on the clock of an Escort, Raid or Demolition run", _, true, 120.0, true, 3600.0);
	g_cvRunCivilianSeconds = CreateConVar("titan_mvm_civilian_seconds", "480", "Seconds the 3 Engineers of a Civilian run must stay alive to win", _, true, 120.0, true, 3600.0);
	g_cvRunEndSeconds = CreateConVar("titan_mvm_run_end_seconds", "18", "Seconds the result of a run shows before the next mission loads", _, true, 5.0, true, 120.0);
	g_cvRunWinXp = CreateConVar("titan_mvm_run_win_xp", "500", "Base XP for each defender when a run is won (titan-economy missionCompleted)", _, true, 0.0, true, 5000.0);
	g_cvRunStepXp = CreateConVar("titan_mvm_run_step_xp", "150", "Base XP for each defender per Escort leg, Raid point, robot sentry or quarter of a Civilian run (titan-economy waveCompleted)", _, true, 0.0, true, 2000.0);
	g_cvRunXpCap = CreateConVar("titan_mvm_run_xp_cap", "1000", "Most base XP one defender gets from one run (0 no cap)", _, true, 0.0, true, 10000.0);
	g_cvRunHitCap = CreateConVar("titan_mvm_run_hit_cap", "0.08", "Most of its max health one hit may take from the Civilian, a Civilian run Engineer or a robot sentry, as a share (0 off)", _, true, 0.0, true, 1.0);
	g_cvRunModel = CreateConVar("titan_mvm_escort_model", "models/player/civilian/civilian.mdl", "Model of the escorted Civilian (Titan content pack). Without this file on the server Escort is not offered");
	AddCommandListener(Run_OnReady, "tournament_player_readystate");
	HookEvent("mvm_begin_wave", Event_RunWaveStart, EventHookMode_PostNoCopy);
	HookEvent("mvm_wave_failed", Event_RunWaveFailed, EventHookMode_PostNoCopy);
	HookEvent("player_death", Event_RunDeath);
	g_hRunHud = CreateHudSynchronizer();
}

void Run_OnMapStart()
{
	Run_Reset();
	PrecacheSound(RUN_SOUND_START, true);
	PrecacheSound(RUN_SOUND_STEP, true);
	PrecacheSound(RUN_SOUND_WON, true);
	PrecacheSound(RUN_SOUND_LOST, true);
	Route_OnMapStart();
	Raid_OnMapStart();
	Engineers_OnMapStart();
}

void Run_OnConfigsExecuted()
{
	Civilian_CheckModel();
}

void Run_OnMapEnd()
{
	Run_Reset();
}

void Run_OnPluginEnd()
{
	Run_Reset();
	Route_Cleanup();
	Engineers_Cleanup();
}

void Run_OnDisconnect(int client)
{
	g_iRunPaid[client] = 0;
	Civilian_OnDisconnect(client);
	Engineers_OnDisconnect(client);
}

/** Seconds on the clock of a run of `kind`. */
static float Run_Seconds(int kind)
{
	return kind == RUN_CIVILIAN ? g_cvRunCivilianSeconds.FloatValue : g_cvRunSeconds.FloatValue;
}

/** Back to no run: objectives removed, TF2's endless values back. */
static void Run_Reset()
{
	Run_StopObjective();
	g_RunPhase = Run_Next(g_RunPhase, RunEvent_Cancel);
	g_iRunKind = RUN_NONE;
	g_iRunSerial++;
	Run_SetEndless(false);
}

/** wave.sp: no "Wave N of M" and no final-wave map vote around a run. */
bool Run_Quiet()
{
	return !Run_ShowsWaves(g_RunPhase);
}

static void Run_SetEndless(bool on)
{
	for (int i = 0; i < sizeof(g_sRunEndless); i++)
	{
		ConVar cv = FindConVar(g_sRunEndless[i]);
		if (cv == null)
		{
			continue;
		}
		if (on)
		{
			if (g_fRunEndlessBefore[i] < 0.0)
			{
				g_fRunEndlessBefore[i] = cv.FloatValue;
			}
			cv.SetFloat(g_fRunEndlessValue[i]);
		}
		else if (g_fRunEndlessBefore[i] >= 0.0)
		{
			cv.SetFloat(g_fRunEndlessBefore[i]);
			g_fRunEndlessBefore[i] = -1.0;
		}
	}
}

/** Endless waves are a cheat setting: sv_cheats going off puts it back, so it is checked every tick. */
static void Run_KeepEndless()
{
	ConVar cv = FindConVar(g_sRunEndless[0]);
	if (cv != null && !cv.BoolValue)
	{
		cv.SetFloat(g_fRunEndlessValue[0]);
		LogMessage("titan-mvm: TF2's endless waves were off during a run; back on");
	}
}

/** vote.sp Vote_Switch: true when `entry` is a run (now armed); a normal mission ends any run. */
bool Run_Switch(int client, MissionEntry entry)
{
	int kind = Run_KindOf(entry.name);
	if (kind == RUN_NONE)
	{
		if (g_RunPhase != RunPhase_Idle)
		{
			LogMessage("titan-mvm: the %s run ends for the mission %s", g_sRunNames[g_iRunKind], entry.name);
			Run_Reset();
		}
		return false;
	}
	char why[64];
	if (!Run_Available(kind, why, sizeof(why)))
	{
		Titan_PrintToChatAll("%s cannot start: %s.", g_sRunNames[kind], why);
		return true;
	}
	Run_StopObjective();
	g_iRunKind = kind;
	g_RunPhase = Run_Next(RunPhase_Idle, RunEvent_Arm);
	g_iRunSerial++;
	Run_SetEndless(true);
	char running[PLATFORM_MAX_PATH];
	Mvm_Popfile(running, sizeof(running));
	if (running[0] != '\0')
	{
		Mission_Load(running);
	}
	if (client != 0)
	{
		char name[TITAN_CHAT_NAME_BYTES];
		TitanChat_StyledName(client, name, sizeof(name));
		Titan_PrintToChatAll("%s set up a %s run: ready up to start.", name, g_sRunNames[kind]);
	}
	else
	{
		Titan_PrintToChatAll("The %s run is set up: ready up to start.", g_sRunNames[kind]);
	}
	int minutes = RoundToCeil(Run_Seconds(kind) / 60.0);
	switch (kind)
	{
		case RUN_ESCORT: Titan_PrintToChatAll("Walk the Civilian to the robots' side within %d minutes. It walks only with one of you close, and the run is lost if it dies.", minutes);
		case RUN_RAID: Titan_PrintToChatAll("Capture %d points on the robots' side within %d minutes, one after another.", Run_PointCount(Route_Length()), minutes);
		case RUN_CIVILIAN: Titan_PrintToChatAll("Keep all %d Engineers alive for %d minutes. They stand at marked spots when the wave starts, and the run is lost the moment one goes down.", RUN_ENGINEERS, minutes);
		default: Titan_PrintToChatAll("Destroy %d robot sentries on the robots' side within %d minutes.", RUN_TARGETS, minutes);
	}
	LogMessage("titan-mvm: %s run armed on %s (route %.0f units)", g_sRunNames[kind], running, Route_Length());
	return true;
}

public void Event_RunWaveStart(Event event, const char[] name, bool dontBroadcast)
{
	if (g_RunPhase != RunPhase_Armed || !Mvm_Playing())
	{
		return;
	}
	g_RunPhase = Run_Next(g_RunPhase, RunEvent_WaveStart);
	g_iRunSerial++;
	g_iRunTicks = 0;
	g_fRunSeconds = Run_Seconds(g_iRunKind);
	g_fRunEndsAt = GetEngineTime() + g_fRunSeconds;
	for (int client = 1; client <= MaxClients; client++)
	{
		g_iRunPaid[client] = 0;
	}
	bool started = false;
	switch (g_iRunKind)
	{
		case RUN_ESCORT: started = Civilian_Start();
		case RUN_CIVILIAN: started = Engineers_Start();
		default: started = Raid_Start(g_iRunKind);
	}
	if (!started)
	{
		Titan_PrintToChatAll("The %s run could not start on this map; the mission goes on as usual.", g_sRunNames[g_iRunKind]);
		LogError("titan-mvm: the %s run could not start", g_sRunNames[g_iRunKind]);
		Run_Reset();
		return;
	}
	EmitSoundToAll(RUN_SOUND_START);
	LogMessage("titan-mvm: %s run live, %.0f s on the clock, %d defenders", g_sRunNames[g_iRunKind], g_fRunSeconds, Scale_Defenders());
	CreateTimer(RUN_TICK, Timer_RunTick, g_iRunSerial, TIMER_REPEAT | TIMER_FLAG_NO_MAPCHANGE);
}

public void Event_RunWaveFailed(Event event, const char[] name, bool dontBroadcast)
{
	if (g_RunPhase == RunPhase_Live)
	{
		Run_End(false, "the robots took the wave");
	}
}

public void Event_RunDeath(Event event, const char[] name, bool dontBroadcast)
{
	if (g_RunPhase != RunPhase_Live)
	{
		return;
	}
	int victim = GetClientOfUserId(event.GetInt("userid"));
	if (g_iRunKind == RUN_ESCORT && Civilian_Is(victim))
	{
		Run_End(false, "the Civilian is down");
	}
	else if (g_iRunKind == RUN_CIVILIAN)
	{
		Engineers_OnDeath(victim);
	}
}

public Action Timer_RunTick(Handle timer, any serial)
{
	if (serial != g_iRunSerial || g_RunPhase != RunPhase_Live)
	{
		return Plugin_Stop;
	}
	Run_KeepEndless();
	float left = g_fRunEndsAt - GetEngineTime();
	if (left <= 0.0 && !Run_WinsOnClock(g_iRunKind))
	{
		Run_End(false, "the clock ran out");
		return Plugin_Stop;
	}
	switch (g_iRunKind)
	{
		case RUN_ESCORT: Civilian_Tick();
		case RUN_CIVILIAN: Engineers_Tick(g_fRunSeconds - left, g_fRunSeconds);
		default: Raid_Tick();
	}
	if (g_RunPhase != RunPhase_Live)
	{
		return Plugin_Stop;
	}
	if (g_iRunTicks++ % 4 == 0)
	{
		Run_ShowHud(left);
	}
	return Plugin_Continue;
}

static void Run_ShowHud(float left)
{
	char clock[16], state[160];
	Run_FormatClock(RoundToCeil(left), clock, sizeof(clock));
	switch (g_iRunKind)
	{
		case RUN_ESCORT: Civilian_State(state, sizeof(state));
		case RUN_CIVILIAN: Engineers_State(state, sizeof(state));
		default: Raid_State(state, sizeof(state));
	}
	SetHudTextParams(-1.0, 0.1, RUN_TICK * 4.0 + 0.3, 255, 200, 60, 255, 0, 0.0, 0.0, 0.0);
	for (int client = 1; client <= MaxClients; client++)
	{
		if (Mvm_IsHuman(client))
		{
			ShowSyncHudText(client, g_hRunHud, "%s · %s · %s", g_sRunNames[g_iRunKind], state, clock);
		}
	}
}

/** run-civilian.sp, run-raid.sp, run-engineers.sp: a leg, point, sentry or quarter of the clock is done; pays the step XP. */
void Run_Step(const char[] text)
{
	EmitSoundToAll(RUN_SOUND_STEP);
	Titan_PrintToChatAll("%s", text);
	Run_Pay(g_cvRunStepXp.IntValue, "waveCompleted");
}

/** Base XP to every defender on RED, at most titan_mvm_run_xp_cap a run. */
static void Run_Pay(int baseXp, const char[] reason)
{
	if (baseXp <= 0 || GetFeatureStatus(FeatureType_Native, "TitanEconomy_AwardXP") != FeatureStatus_Available)
	{
		return;
	}
	for (int client = 1; client <= MaxClients; client++)
	{
		if (!Mvm_IsHuman(client) || GetClientTeam(client) != view_as<int>(TFTeam_Red))
		{
			continue;
		}
		int pay = Run_Reward(baseXp, g_iRunPaid[client], g_cvRunXpCap.IntValue);
		if (pay > 0)
		{
			g_iRunPaid[client] += pay;
			TitanEconomy_AwardXP(client, pay * 1000, reason);
		}
	}
}

/** The run is won or lost: the result screen, the rewards, then the next mission. */
void Run_End(bool won, const char[] why)
{
	if (g_RunPhase != RunPhase_Live)
	{
		return;
	}
	g_RunPhase = Run_Next(g_RunPhase, won ? RunEvent_Won : RunEvent_Lost);
	g_bRunWon = won;
	g_iRunSerial++;
	Run_StopObjective();
	if (won)
	{
		Run_Pay(g_cvRunWinXp.IntValue, "missionCompleted");
	}
	char map[PLATFORM_MAX_PATH];
	GetCurrentMap(map, sizeof(map));
	LogMessage("titan-mvm: %s run %s on %s: %s", g_sRunNames[g_iRunKind], won ? "won" : "lost", map, why);
	Titan_PrintToChatAll("%s %s: %s.", g_sRunNames[g_iRunKind], won ? "won" : "lost", why);
	EmitSoundToAll(won ? RUN_SOUND_WON : RUN_SOUND_LOST);
	Run_RoundWin(won ? TFTeam_Red : TFTeam_Blue);
	g_fRunNextAt = GetEngineTime() + g_cvRunEndSeconds.FloatValue;
	Run_ShowOver();
	CreateTimer(1.0, Timer_RunOver, g_iRunSerial, TIMER_REPEAT | TIMER_FLAG_NO_MAPCHANGE);
}

/** TF2's own result screen (Renown ForceRenownRoundWin). */
static void Run_RoundWin(TFTeam team)
{
	int entity = CreateEntityByName("game_round_win");
	if (entity == -1)
	{
		return;
	}
	char text[4];
	IntToString(view_as<int>(team), text, sizeof(text));
	DispatchKeyValue(entity, "TeamNum", text);
	DispatchKeyValue(entity, "force_map_reset", "1");
	DispatchSpawn(entity);
	SetVariantInt(view_as<int>(team));
	AcceptEntityInput(entity, "SetTeam");
	AcceptEntityInput(entity, "RoundWin");
	RemoveEntity(entity);
}

static void Run_ShowOver()
{
	char line[96];
	Run_EndLine(line, sizeof(line), g_sRunNames[g_iRunKind], g_bRunWon, RoundToCeil(g_fRunNextAt - GetEngineTime()));
	if (g_bRunWon)
	{
		SetHudTextParams(-1.0, 0.1, 1.3, 120, 220, 120, 255, 0, 0.0, 0.0, 0.0);
	}
	else
	{
		SetHudTextParams(-1.0, 0.1, 1.3, 230, 90, 70, 255, 0, 0.0, 0.0, 0.0);
	}
	for (int client = 1; client <= MaxClients; client++)
	{
		if (Mvm_IsHuman(client))
		{
			ShowSyncHudText(client, g_hRunHud, "%s", line);
		}
	}
}

public Action Timer_RunOver(Handle timer, any serial)
{
	if (serial != g_iRunSerial || g_RunPhase != RunPhase_Over)
	{
		return Plugin_Stop;
	}
	Run_ShowOver();
	if (GetEngineTime() < g_fRunNextAt)
	{
		return Plugin_Continue;
	}
	LogMessage("titan-mvm: the %s run is over; loading the next mission", g_sRunNames[g_iRunKind]);
	Run_Reset();
	Mission_LoadRandom();
	return Plugin_Stop;
}

/** Holds readying up while a finished run shows its result (Renown mission_end.inc). */
public Action Run_OnReady(int client, const char[] command, int argc)
{
	if (g_RunPhase != RunPhase_Over || client < 1 || client > MaxClients || !IsClientInGame(client))
	{
		return Plugin_Continue;
	}
	bool ready = GameRules_GetProp("m_bPlayerReady", 1, client) != 0;
	bool want = argc >= 1 ? GetCmdArgInt(1) != 0 : !ready;
	if (!Run_HoldsReady(g_RunPhase, want, ready))
	{
		return Plugin_Continue;
	}
	if (!IsFakeClient(client))
	{
		PrintCenterText(client, "The run is over: the next mission is loading");
	}
	return Plugin_Handled;
}

static void Run_StopObjective()
{
	Civilian_Stop();
	Raid_Stop();
	Engineers_Stop();
	Route_Hide();
}
