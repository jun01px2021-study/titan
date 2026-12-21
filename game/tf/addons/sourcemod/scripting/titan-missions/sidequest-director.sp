// titan-missions: side quest director (#865, #670). Picks when a side quest
// starts: at random during a match (titan_sidequests_random 1, #670) or by
// the staff `sm_forcecontract` (#1251; `sm_sidequest` is its old name, and
// `goto` is for staff tests). Players see each one as a team contract. Never
// the same kind twice in a row, only kinds this map and server can host, never
// while a law team mission (run.sp) runs or in the blocked game modes. Between MvM waves
// only the no upgrades round may start (#1090). On MvM a new Sentry Buster or
// giant robot can start the matching quest at once (#1086, #1088), with the
// same checks as a draw.
// The start, the end and the round hooks are in sidequest-lifecycle.sp.

#define SQ_DRAW_CHECK 10.0

/** The team that owns the next side quest: the only team in one-team modes, else RED and BLU by turns. */
static int SideQuest_NextTeam()
{
	int single = QL_SingleTeam();
	if (single != -1)
	{
		return single;
	}
	if (g_iSqLastTeam == view_as<int>(TFTeam_Red))
	{
		return view_as<int>(TFTeam_Blue);
	}
	if (g_iSqLastTeam == view_as<int>(TFTeam_Blue))
	{
		return view_as<int>(TFTeam_Red);
	}
	return GetRandomInt(0, 1) == 0 ? view_as<int>(TFTeam_Red) : view_as<int>(TFTeam_Blue);
}

/** May a random draw run now? */
static bool SideQuest_CanDraw()
{
	if (!g_cvSqEnabled.BoolValue || !g_cvSqRandom.BoolValue || SideQuest_IsActive() || Mission_IsActive())
	{
		return false;
	}
	// MvM between waves: only the no upgrades round may start (#1090).
	if (GameRules_GetProp("m_bInWaitingForPlayers") != 0 || (!SideQuestNoUpgrades_CanStart()
		&& (GameRules_GetProp("m_bInSetup") != 0 || GameRules_GetRoundState() != RoundState_RoundRunning)))
	{
		return false;
	}
	if (SideQuest_CountPlaying() < g_cvSqMinPlayers.IntValue)
	{
		return false;
	}
	return !SideQuest_MapBlocked();
}

/** This game mode or map is on titan_sidequests_blocked (races check it too). */
bool SideQuest_MapBlocked()
{
	char blocked[512];
	char path[PLATFORM_MAX_PATH];
	char map[PLATFORM_MAX_PATH];
	g_cvSqBlocked.GetString(blocked, sizeof(blocked));
	GetCurrentMap(path, sizeof(path));
	GetMapDisplayName(path, map, sizeof(map));
	return SideQuest_IsBlocked(blocked, g_sServerType, map);
}

/**
 * May an MvM moment (a new robot, a won wave) start `kind` now? The checks
 * of a random draw: on, nothing running, not the last kind, the draw
 * interval passed, `kind` on titan_sidequests_kinds, then the chance.
 */
static bool SideQuest_CanReact(int kind)
{
	if (!g_cvSqEnabled.BoolValue || !g_cvSqRandom.BoolValue || SideQuest_IsActive() || Mission_IsActive()
		|| kind == g_iSqLastKind || GetGameTime() < g_flSqNextDraw)
	{
		return false;
	}
	char kinds[256];
	g_cvSqKinds.GetString(kinds, sizeof(kinds));
	if ((SideQuest_ParseKinds(kinds) & (1 << kind)) == 0 || SideQuest_CountPlaying() < g_cvSqMinPlayers.IntValue || SideQuest_MapBlocked())
	{
		return false;
	}
	return SideQuest_ChanceHits(g_cvSqChance.IntValue, GetRandomInt(0, 99));
}

/** A Sentry Buster spawned on MvM (#1088): stop the Sentry Buster, while a sentry stands. */
void SideQuest_ReactBuster(int client)
{
	int team = view_as<int>(TFTeam_Red);
	if (!Titan_IsMvM() || !SideQuestMvM_WaveRunning() || !SideQuestMvM_SentryUp(team) || !SideQuest_CanReact(SQ_KIND_BUSTER))
	{
		return;
	}
	char why[96];
	g_iSqPick = client;
	if (!SideQuest_Begin(SQ_KIND_BUSTER, team, why, sizeof(why)))
	{
		LogMessage("Team contract buster skipped: %s", why);
	}
	g_iSqPick = 0;
}

/** A giant robot spawned on MvM (#1086): the giant hunt that waits for one, else a chance at a new one. */
void SideQuest_ReactGiant(int client)
{
	int team = view_as<int>(TFTeam_Red);
	if (g_flSqGiantWaitUntil > 0.0 && GetGameTime() <= g_flSqGiantWaitUntil)
	{
		team = g_iSqGiantWaitTeam;
		g_flSqGiantWaitUntil = 0.0;
	}
	else if (!Titan_IsMvM() || !SideQuestMvM_WaveRunning() || !SideQuest_CanReact(SQ_KIND_GIANT))
	{
		return;
	}
	char why[96];
	g_iSqPick = client;
	if (!SideQuest_Begin(SQ_KIND_GIANT, team, why, sizeof(why)))
	{
		LogMessage("Team contract giant skipped: %s", why);
	}
	g_iSqPick = 0;
}

/** A random kind of `allowed` (one bit a kind) for `team`, tried until one can start. */
static bool SideQuest_BeginRandom(int allowed, int team, char[] why, int maxlen)
{
	if (SideQuest_IsActive())
	{
		strcopy(why, maxlen, "a team contract is already running");
		return false;
	}
	g_iSqTeam = team;
	int feasible = SideQuestKinds_Feasible() & allowed;
	if (SideQuestNoUpgrades_CanStart())
	{
		feasible &= 1 << SQ_KIND_NOUPGRADES; // between waves nothing else starts
	}
	strcopy(why, maxlen, "no team contract fits this map and server now");
	for (int tries = 0; tries < SQ_KIND_COUNT; tries++)
	{
		int kind = SideQuest_PickKind(feasible, g_iSqLastKind, GetRandomInt(0, 99));
		if (kind == SQ_KIND_NONE)
		{
			return false;
		}
		if (SideQuest_Begin(kind, team, why, maxlen))
		{
			return true;
		}
		feasible &= ~(1 << kind);
	}
	return false;
}

public Action SideQuest_DrawTimer(Handle timer)
{
	float now = GetGameTime();
	if (g_flSqGiantWaitUntil > 0.0 && now > g_flSqGiantWaitUntil)
	{
		g_flSqGiantWaitUntil = 0.0;
		LogMessage("Team contract giant skipped: no giant spawned within 30 s");
	}
	if (g_flSqNextDraw == 0.0)
	{
		g_flSqNextDraw = now + g_cvSqInterval.FloatValue;
	}
	if (now < g_flSqNextDraw || !SideQuest_CanDraw())
	{
		return Plugin_Continue;
	}
	g_flSqNextDraw = now + g_cvSqInterval.FloatValue;
	if (!SideQuest_ChanceHits(g_cvSqChance.IntValue, GetRandomInt(0, 99)))
	{
		return Plugin_Continue;
	}
	char kinds[256];
	char why[96];
	g_cvSqKinds.GetString(kinds, sizeof(kinds));
	if (!SideQuest_BeginRandom(SideQuest_ParseKinds(kinds), SideQuest_NextTeam(), why, sizeof(why)))
	{
		LogMessage("Team contract draw skipped: %s", why);
	}
	return Plugin_Continue;
}

/** `sm_forcecontract` (and its old name `sm_sidequest`): staff force-start, stop or goto (#1251). */
public Action Command_ForceContract(int client, int args)
{
	if (!g_cvSqEnabled.BoolValue)
	{
		ReplyToCommand(client, TITAN_TAG_PLAIN ... "Team contracts are off on this server (titan_sidequests 0).");
		return Plugin_Handled;
	}
	char arg[16];
	GetCmdArg(1, arg, sizeof(arg));
	if (args < 1)
	{
		char list[384];
		SideQuest_KindList(list, sizeof(list));
		ReplyToCommand(client, TITAN_TAG_PLAIN ... "Usage: sm_forcecontract <id|random|stop> [red|blue], or sm_forcecontract goto (player). Ids: %s.", list);
		if (SideQuest_IsActive())
		{
			ReplyToCommand(client, TITAN_TAG_PLAIN ... "Running: %s for team %d, %d s left. Kinds possible now: %d (bits).", g_sSqKindIds[g_iSqKind], g_iSqTeam, SideQuest_Left(), SideQuestKinds_Feasible());
		}
		return Plugin_Handled;
	}
	if (StrEqual(arg, "stop", false))
	{
		if (!SideQuest_IsActive())
		{
			ReplyToCommand(client, TITAN_TAG_PLAIN ... "No team contract is running.");
			return Plugin_Handled;
		}
		LogAction(client, -1, "\"%L\" stopped team contract \"%s\" (run %s)", client, g_sSqKindIds[g_iSqKind], g_sSqRunKey);
		SideQuest_Finish(-1, "stopped by staff", false);
		ReplyToCommand(client, TITAN_TAG_PLAIN ... "Team contract stopped.");
		return Plugin_Handled;
	}
	if (StrEqual(arg, "goto", false))
	{
		char pattern[64];
		GetCmdArg(2, pattern, sizeof(pattern));
		if (pattern[0] == '\0')
		{
			strcopy(pattern, sizeof(pattern), "@me");
		}
		SideQuest_Goto(client, pattern);
		return Plugin_Handled;
	}
	if (SideQuest_IsActive())
	{
		ReplyToCommand(client, TITAN_TAG_PLAIN ... "A team contract is already running (sm_forcecontract stop ends it).");
		return Plugin_Handled;
	}
	int kind = SideQuest_KindFromId(arg);
	bool pickRandom = StrEqual(arg, "random", false);
	if (kind == SQ_KIND_NONE && !pickRandom)
	{
		char list[384];
		SideQuest_KindList(list, sizeof(list));
		ReplyToCommand(client, TITAN_TAG_PLAIN ... "Unknown team contract \"%s\". Ids: %s, random, stop.", arg, list);
		return Plugin_Handled;
	}
	int team = SideQuest_NextTeam();
	char side[8];
	GetCmdArg(2, side, sizeof(side));
	if (QL_SingleTeam() == -1 && StrEqual(side, "red", false))
	{
		team = view_as<int>(TFTeam_Red);
	}
	else if (QL_SingleTeam() == -1 && (StrEqual(side, "blue", false) || StrEqual(side, "blu", false)))
	{
		team = view_as<int>(TFTeam_Blue);
	}
	// #1274: on PvP a one-team kind is a RED and BLU race, unless staff named a team.
	g_bSqForcedTeam = QL_SingleTeam() == -1 && (StrEqual(side, "red", false) || StrEqual(side, "blue", false) || StrEqual(side, "blu", false));
	char why[96];
	bool started = pickRandom
		? SideQuest_BeginRandom((1 << SQ_KIND_COUNT) - 1, team, why, sizeof(why))
		: SideQuest_Begin(kind, team, why, sizeof(why));
	g_bSqForcedTeam = false;
	if (!started)
	{
		ReplyToCommand(client, TITAN_TAG_PLAIN ... "The team contract did not start: %s.", why);
		LogAction(client, -1, "\"%L\" tried to force team contract \"%s\": %s", client, arg, why);
		return Plugin_Handled;
	}
	if (g_bSqRace)
	{
		LogAction(client, -1, "\"%L\" forced team contract race \"%s\" for RED and BLU (run %s)", client, g_sSqKindIds[g_iSqKind], g_sSqRunKey);
		ReplyToCommand(client, TITAN_TAG_PLAIN ... "Team contract race \"%s\" started for RED and BLU: %s.", g_sSqKindIds[g_iSqKind], g_sSqGoal);
		return Plugin_Handled;
	}
	LogAction(client, -1, "\"%L\" forced team contract \"%s\" for team %d (run %s)", client, g_sSqKindIds[g_iSqKind], g_iSqTeam, g_sSqRunKey);
	ReplyToCommand(client, TITAN_TAG_PLAIN ... "Team contract \"%s\" started for team %d: %s.", g_sSqKindIds[g_iSqKind], g_iSqTeam, g_sSqGoal);
	return Plugin_Handled;
}

/** Every kind id, comma-separated, for the command's replies. */
static void SideQuest_KindList(char[] out, int maxlen)
{
	out[0] = '\0';
	for (int kind = 0; kind < SQ_KIND_COUNT; kind++)
	{
		Format(out, maxlen, "%s%s%s", out, kind == 0 ? "" : ", ", g_sSqKindIds[kind]);
	}
}

/**
 * Staff and test helper: puts the living players `pattern` names around the
 * running quest's objective (the Civilian, an Engineer or the zone).
 */
static void SideQuest_Goto(int client, const char[] pattern)
{
	float spot[3];
	if (!SideQuest_IsActive() || !SideQuestNpc_ObjectiveSpot(spot))
	{
		ReplyToCommand(client, TITAN_TAG_PLAIN ... "No team contract with a spot to go to is running.");
		return;
	}
	int targets[MAXPLAYERS];
	char label[MAX_TARGET_LENGTH];
	bool labelIsPhrase;
	int count = ProcessTargetString(pattern, client, targets, sizeof(targets), COMMAND_FILTER_ALIVE, label, sizeof(label), labelIsPhrase);
	if (count <= 0)
	{
		ReplyToTargetError(client, count);
		return;
	}
	float zero[3];
	int moved = 0;
	for (int i = 0; i < count; i++)
	{
		if (g_bSqBot[targets[i]])
		{
			continue;
		}
		float turn = 6.2832 * float(moved) / float(count);
		float at[3];
		at[0] = spot[0] + 90.0 * Cosine(turn);
		at[1] = spot[1] + 90.0 * Sine(turn);
		at[2] = spot[2] + 8.0;
		TeleportEntity(targets[i], at, NULL_VECTOR, zero);
		moved++;
	}
	ReplyToCommand(client, TITAN_TAG_PLAIN ... "Moved %d player(s) to the team contract.", moved);
	LogMessage("Team contract goto: %d player(s) moved to the %s objective", moved, g_sSqKindIds[g_iSqKind]);
}
